from __future__ import annotations

from functools import lru_cache
import logging
from pathlib import Path
from typing import Iterable, Protocol
import boto3
from botocore.config import Config as BotoConfig
from fastapi import Depends, HTTPException, status
from starlette.concurrency import run_in_threadpool

from api.core.config import Settings, get_settings

logger = logging.getLogger("unitrade.storage")


class StorageBackend(Protocol):
    async def put_object(self, key: str, data: bytes, content_type: str) -> str: ...
    async def get_object(self, key: str) -> tuple[bytes, str]: ...
    async def delete_object(self, key: str) -> None: ...


class LocalStorageBackend:
    """Stores uploaded images on local disk under UPLOAD_DIR for local testing."""

    def __init__(self, upload_dir: str) -> None:
        self.root = Path(upload_dir).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, key: str) -> Path:
        target = (self.root / key.lstrip("/")).resolve()
        if not target.is_relative_to(self.root):
            raise HTTPException(status_code=400, detail="Invalid media path.")
        return target

    async def put_object(self, key: str, data: bytes, content_type: str) -> str:
        target = self._safe_path(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        await run_in_threadpool(target.write_bytes, data)
        return f"/api/media/{key}"

    async def get_object(self, key: str) -> tuple[bytes, str]:
        target = self._safe_path(key)
        if not target.is_file():
            raise HTTPException(status_code=404, detail="Media not found.")
        data = await run_in_threadpool(target.read_bytes)
        ext = target.suffix.lower()
        mime = (
            "image/webp"
            if ext == ".webp"
            else "image/png"
            if ext == ".png"
            else "image/jpeg"
        )
        return data, mime

    async def delete_object(self, key: str) -> None:
        target = self._safe_path(key)
        if target.is_file():
            await run_in_threadpool(target.unlink)


class R2StorageBackend:
    """Stores uploaded images in Cloudflare R2 (S3-compatible) for production."""

    def __init__(self, settings: Settings) -> None:
        endpoint = settings.effective_r2_endpoint
        if (
            not endpoint
            or not settings.r2_access_key_id
            or not settings.r2_secret_access_key
            or not settings.r2_bucket_name
        ):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Cloudflare R2 credentials are not configured.",
            )
        self.bucket = settings.r2_bucket_name
        self.public_base_url = settings.r2_public_base_url.rstrip("/")
        self.client = boto3.client(
            "s3",
            endpoint_url=endpoint,
            aws_access_key_id=settings.r2_access_key_id,
            aws_secret_access_key=settings.r2_secret_access_key,
            region_name="auto",
            config=BotoConfig(signature_version="s3v4"),
        )

    async def put_object(self, key: str, data: bytes, content_type: str) -> str:
        await run_in_threadpool(
            self.client.put_object,
            Bucket=self.bucket,
            Key=key,
            Body=data,
            ContentType=content_type,
            CacheControl="public, max-age=31536000, immutable",
        )
        if self.public_base_url:
            return f"{self.public_base_url}/{key}"
        return f"/api/media/{key}"

    async def get_object(self, key: str) -> tuple[bytes, str]:
        try:
            resp = await run_in_threadpool(
                self.client.get_object, Bucket=self.bucket, Key=key
            )
        except Exception as exc:
            raise HTTPException(status_code=404, detail="Media not found.") from exc
        body = await run_in_threadpool(resp["Body"].read)
        content_type = resp.get("ContentType", "image/webp")
        return body, content_type

    async def delete_object(self, key: str) -> None:
        await run_in_threadpool(
            self.client.delete_object, Bucket=self.bucket, Key=key
        )


@lru_cache(maxsize=8)
def _get_cached_storage(
    storage_backend: str,
    upload_dir: str,
    r2_account_id: str,
    r2_access_key_id: str,
    r2_secret_access_key: str,
    r2_bucket_name: str,
    r2_endpoint_url: str,
    r2_public_base_url: str,
) -> StorageBackend:
    if storage_backend == "r2":
        cfg = Settings(
            _env_file=None,
            storage_backend=storage_backend,
            r2_account_id=r2_account_id,
            r2_access_key_id=r2_access_key_id,
            r2_secret_access_key=r2_secret_access_key,
            r2_bucket_name=r2_bucket_name,
            r2_endpoint_url=r2_endpoint_url,
            r2_public_base_url=r2_public_base_url,
        )
        return R2StorageBackend(cfg)
    return LocalStorageBackend(upload_dir)


def get_storage(settings: Settings = Depends(get_settings)) -> StorageBackend:
    return _get_cached_storage(
        settings.storage_backend,
        settings.upload_dir,
        settings.r2_account_id,
        settings.r2_access_key_id,
        settings.r2_secret_access_key,
        settings.r2_bucket_name,
        settings.r2_endpoint_url,
        settings.r2_public_base_url,
    )


def validate_image_magic_bytes(data: bytes, content_type: str) -> None:
    """Verify binary signature matches the declared image MIME type."""
    if content_type == "image/jpeg":
        valid = data.startswith(b"\xff\xd8\xff")
    elif content_type == "image/png":
        valid = data.startswith(b"\x89PNG\r\n\x1a\n")
    elif content_type == "image/webp":
        valid = len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    else:
        valid = False

    if not valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file contents do not match a valid JPEG, PNG, or WebP image.",
        )


def extract_storage_key(path: str, user_id: str, settings: Settings) -> str | None:
    """Resolve an image URL/path back to its `<user_id>/<filename>` storage key."""
    if not path:
        return None
    prefixes = [f"/api/media/{user_id}/", f"{user_id}/"]
    if settings.r2_public_base_url:
        prefixes.append(f"{settings.r2_public_base_url.rstrip('/')}/{user_id}/")
    for prefix in prefixes:
        if path.startswith(prefix):
            suffix = path[len(prefix) :].lstrip("/")
            if suffix and ".." not in suffix and "/" not in suffix:
                return f"{user_id}/{suffix}"
    return None


async def delete_media_paths(
    storage: StorageBackend,
    paths: Iterable[str | None],
    user_id: str,
    settings: Settings,
) -> None:
    """Best-effort cleanup of orphaned image objects in storage."""
    seen_keys: set[str] = set()
    for p in paths:
        if not p:
            continue
        key = extract_storage_key(p, user_id, settings)
        if not key or key in seen_keys:
            continue
        seen_keys.add(key)
        try:
            await storage.delete_object(key)
        except Exception:
            logger.warning("Failed to delete orphaned media key %s", key, exc_info=True)
