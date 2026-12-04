import re
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


UPLOADED_VIDEO_URL = re.compile(r"^/uploads/videos/[A-Za-z0-9_-]+\.(mp4|webm|ogg|mov)$", re.IGNORECASE)


class VideoBase(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    description: Optional[str] = None
    video_url: str = Field(min_length=4, max_length=500)
    duration: Optional[int] = Field(default=None, ge=0, le=86400)
    position: int = Field(default=1, ge=1, le=5000)
    is_preview: bool = False


class VideoCreate(VideoBase):
    course_id: int

    @field_validator("video_url")
    @classmethod
    def check_video_url(cls, value: str) -> str:
        """Allow only web links or a file this server stored itself.

        Deleting a video also deletes its file under /uploads/videos/, so a
        crafted value such as "/uploads/videos/../../main.py" must never be stored.
        """
        value = value.strip()
        if value.lower().startswith(("http://", "https://")):
            return value
        if UPLOADED_VIDEO_URL.fullmatch(value):
            return value
        raise ValueError(
            "video_url must start with http:// or https://, or be a file uploaded to /uploads/videos/"
        )


class VideoUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    video_url: Optional[str] = None
    duration: Optional[int] = None
    position: Optional[int] = None
    is_preview: Optional[bool] = None


class VideoResponse(BaseModel):
    id: int
    course_id: int
    position: int
    title: str
    description: Optional[str] = None
    # None when the lesson is locked for the caller (not a preview and not logged in).
    video_url: Optional[str] = None
    duration: Optional[int] = None
    is_preview: bool = False
    locked: bool = False

    model_config = ConfigDict(from_attributes=True)
