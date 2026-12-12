from __future__ import annotations

from pathlib import Path
from typing import Protocol
import boto3
from botocore.config import Config as BotoConfig
from fastapi import Depends, HTTPException, status
from starlette.concurrency import run_in_threadpool

from api.core.config import Settings, get_settings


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
        if not str(target).startswith(str(self.root)):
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


def get_storage(settings: Settings = Depends(get_settings)) -> StorageBackend:
    if settings.storage_backend == "r2":
        return R2StorageBackend(settings)
    return LocalStorageBackend(settings.upload_dir)
