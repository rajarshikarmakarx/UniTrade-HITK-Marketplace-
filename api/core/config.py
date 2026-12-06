from __future__ import annotations

import os
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://unitrade:unitrade_dev_pass@localhost:5432/unitrade"
    jwt_secret: str = "dev-only-change-me-32-chars-minimum-secret"
    access_token_minutes: int = 30
    refresh_token_days: int = 30

    brevo_api_key: str = ""
    brevo_sender_email: str = "noreply@unitrade.campus"
    brevo_sender_name: str = "UniTrade Campus Marketplace"
    allow_dev_otp_log: bool = True

    allowed_email_domains: str = "heritageit.edu.in"
    email_roll_number_regex: str = ""
    cron_secret: str = ""
    upload_dir: str = "./uploads"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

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


@lru_cache
def get_settings() -> Settings:
    return Settings(
        database_url=os.getenv(
            "DATABASE_URL",
            "postgresql://unitrade:unitrade_dev_pass@localhost:5432/unitrade",
        ),
        jwt_secret=os.getenv(
            "JWT_SECRET", "dev-only-change-me-32-chars-minimum-secret"
        ),
        access_token_minutes=int(os.getenv("ACCESS_TOKEN_MINUTES", "30")),
        refresh_token_days=int(os.getenv("REFRESH_TOKEN_DAYS", "30")),
        brevo_api_key=os.getenv("BREVO_API_KEY", ""),
        brevo_sender_email=os.getenv("BREVO_SENDER_EMAIL", "noreply@unitrade.campus"),
        brevo_sender_name=os.getenv("BREVO_SENDER_NAME", "UniTrade Campus Marketplace"),
        allow_dev_otp_log=os.getenv("ALLOW_DEV_OTP_LOG", "true").lower() == "true",
        allowed_email_domains=os.getenv("ALLOWED_EMAIL_DOMAINS", "heritageit.edu.in"),
        email_roll_number_regex=os.getenv("EMAIL_ROLL_NUMBER_REGEX", ""),
        cron_secret=os.getenv("CRON_SECRET", ""),
        upload_dir=os.getenv("UPLOAD_DIR", "./uploads"),
        cors_origins=os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
        ),
    )
