from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql://unitrade:unitrade_dev_pass@localhost:5432/unitrade"
    jwt_secret: str = "dev-only-change-me-32-chars-minimum-secret"
    access_token_minutes: int = 30
    refresh_token_days: int = 30

    brevo_api_key: str = ""
    brevo_sender_email: str = "noreply@unitrade.campus"
    brevo_sender_name: str = "UniTrade Campus Marketplace"
    app_base_url: str = "http://localhost:5173"
    pending_messages_email_threshold: int = 3
    pending_messages_email_cooldown_seconds: int = 43200
    allow_dev_otp_log: bool = True
    allow_dev_login: bool = False
    dev_login_password: str = "unitrade-dev"

    allowed_email_domains: str = "heritageit.edu.in"
    email_roll_number_regex: str = ""
    cron_secret: str = ""

    storage_backend: str = "local"  # "local" | "r2"
    upload_dir: str = "./uploads"
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket_name: str = "unitrade-media"
    r2_endpoint_url: str = ""
    r2_public_base_url: str = ""

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    @field_validator("storage_backend")
    @classmethod
    def normalize_storage_backend(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("r2_public_base_url")
    @classmethod
    def normalize_r2_public_url(cls, v: str) -> str:
        return v.strip().rstrip("/")

    @property
    def allowed_domains_list(self) -> list[str]:
        return [
            d.strip().lower().lstrip("@")
            for d in self.allowed_email_domains.split(",")
            if d.strip()
        ]

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def effective_r2_endpoint(self) -> str:
        if self.r2_endpoint_url:
            return self.r2_endpoint_url.rstrip("/")
        if self.r2_account_id:
            return f"https://{self.r2_account_id}.r2.cloudflarestorage.com"
        return ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
