from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


AcademicYear = Literal[
    "1st Year",
    "2nd Year",
    "3rd Year",
    "4th Year",
    "5th Year",
    "Postgraduate",
]

ConditionType = Literal["new", "like_new", "good", "fair"]

ReportReason = Literal[
    "Spam",
    "Prohibited item",
    "Misleading or fake",
    "Harassment",
    "Scam attempt",
    "Inappropriate content",
    "Other",
]


class CheckEmailRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        val = v.strip().lower()
        if "@" not in val or "." not in val.split("@", 1)[1]:
            raise ValueError("Please enter a valid email address.")
        return val


class VerifyOtpRequest(CheckEmailRequest):
    otp: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class DevLoginRequest(CheckEmailRequest):
    password: str = Field(min_length=1, max_length=200)
    is_admin: bool = False


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(min_length=16, max_length=500)


class CheckEmailResponse(BaseModel):
    allowed: bool
    domain: str
    message: str


class OnboardingRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    department: str = Field(min_length=2, max_length=80)
    academic_year: AcademicYear
    avatar_url: str | None = Field(default=None, max_length=500)

    @field_validator("full_name", "department")
    @classmethod
    def strip_required(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Must be at least 2 characters.")
        return cleaned


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=80)
    department: str | None = Field(default=None, min_length=2, max_length=80)
    academic_year: AcademicYear | None = None
    avatar_url: str | None = Field(default=None, max_length=500)


class ReverifyRequest(BaseModel):
    academic_year: AcademicYear


class ListingImageInput(BaseModel):
    storage_path: str = Field(min_length=3, max_length=500)
    thumb_path: str | None = Field(default=None, max_length=500)


class ListingCreateRequest(BaseModel):
    category_id: str = Field(min_length=1)
    title: str = Field(min_length=5, max_length=80)
    description: str = Field(default="", max_length=1000)
    price_inr: int = Field(gt=0, le=1_000_000)
    condition: ConditionType
    images: list[ListingImageInput] = Field(min_length=1, max_length=6)

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 5 or len(cleaned) > 80:
            raise ValueError("Title must be between 5 and 80 characters.")
        return cleaned


class ListingUpdateRequest(BaseModel):
    category_id: str | None = None
    title: str | None = Field(default=None, min_length=5, max_length=80)
    description: str | None = Field(default=None, max_length=1000)
    price_inr: int | None = Field(default=None, gt=0, le=1_000_000)
    condition: ConditionType | None = None
    images: list[ListingImageInput] | None = Field(default=None, min_length=1, max_length=6)


class ListingStatusRequest(BaseModel):
    status: Literal["available", "sold", "renew"]


class ConversationCreateRequest(BaseModel):
    listing_id: str = Field(min_length=1)


class MessageCreateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=1000)

    @field_validator("body")
    @classmethod
    def validate_body(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty.")
        if len(cleaned) > 1000:
            raise ValueError("Message cannot exceed 1000 characters.")
        return cleaned


class ReportCreateRequest(BaseModel):
    target_type: Literal["listing", "user", "conversation"]
    target_id: str = Field(min_length=1)
    reason: ReportReason
    notes: str = Field(default="", max_length=500)


class AdminReasonRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class AdminResolveReportRequest(BaseModel):
    status: Literal["resolved", "dismissed"]
    resolution_notes: str = Field(default="", max_length=500)
    action: Literal["none", "remove_listing", "suspend_user"] = "none"
