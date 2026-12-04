from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth.dependencies import get_optional_user
from app.database import get_db
from app.models.course import Course
from app.models.user import User
from app.models.video import Video
from app.schemas.video import VideoResponse
from app.serializers import serialize_video


router = APIRouter(prefix="/api/videos", tags=["Videos"])


@router.get("/course/{course_id}", response_model=List[VideoResponse])
def get_videos_by_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    videos = db.query(Video).filter(Video.course_id == course_id).order_by(Video.position.asc()).all()
    return [serialize_video(video, can_watch_all=current_user is not None) for video in videos]


@router.get("/{video_id}", response_model=VideoResponse)
def get_video(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    return serialize_video(video, can_watch_all=current_user is not None)
