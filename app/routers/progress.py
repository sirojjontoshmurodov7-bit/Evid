from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.database import get_db
from app.models.progress import Progress
from app.models.user import User
from app.models.video import Video
from app.schemas.progress import ProgressCreate, ProgressResponse, ProgressWithVideo


router = APIRouter(prefix="/api/progress", tags=["Progress"])


@router.post("/", response_model=ProgressResponse, status_code=status.HTTP_201_CREATED)
def track_progress(
    progress_data: ProgressCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    video = db.query(Video).filter(Video.id == progress_data.video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")

    watched_time = max(progress_data.watched_time or 0, 0)
    if video.duration:
        watched_time = min(watched_time, video.duration)

    completed = bool(progress_data.completed)
    if video.duration and watched_time >= max(video.duration - 15, int(video.duration * 0.95)):
        completed = True

    existing = (
        db.query(Progress)
        .filter(
            Progress.user_id == current_user.id,
            Progress.video_id == progress_data.video_id,
        )
        .first()
    )

    if existing:
        existing.completed = existing.completed or completed
        existing.watched_time = max(existing.watched_time or 0, watched_time)
        db.commit()
        db.refresh(existing)
        return existing

    new_progress = Progress(
        user_id=current_user.id,
        video_id=progress_data.video_id,
        completed=completed,
        watched_time=watched_time,
    )
    db.add(new_progress)
    db.commit()
    db.refresh(new_progress)
    return new_progress


@router.get("/my", response_model=List[ProgressWithVideo])
def get_my_progress(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    records = (
        db.query(Progress)
        .filter(Progress.user_id == current_user.id)
        .order_by(Progress.updated_at.desc())
        .all()
    )

    result = []
    for record in records:
        video = db.query(Video).filter(Video.id == record.video_id).first()
        result.append(
            ProgressWithVideo(
                id=record.id,
                user_id=record.user_id,
                video_id=record.video_id,
                completed=record.completed,
                watched_time=record.watched_time,
                updated_at=record.updated_at,
                video_title=video.title if video else None,
                course_id=video.course_id if video else None,
                video_duration=video.duration if video else None,
            )
        )


    return result
