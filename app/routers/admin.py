import re
import shutil
from pathlib import Path
from typing import List
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.auth.dependencies import get_admin_user
from app.database import get_db
from app.models.course import Course
from app.models.user import User, UserRole
from app.models.video import Video
from app.schemas.course import CourseCreate, CourseDetail
from app.schemas.user import UserAdminUpdate, UserResponse
from app.schemas.video import VideoCreate, VideoResponse


router = APIRouter(prefix="/api/admin", tags=["Admin"])
UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads" / "videos"
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".webm", ".ogg", ".mov"}


def _course_payload(course: Course) -> CourseDetail:
    return CourseDetail(
        id=course.id,
        slug=course.slug,
        title=course.title,
        category=course.category,
        short_description=course.short_description,
        description=course.description,
        instructor_name=course.instructor_name,
        level=course.level,
        accent_color=course.accent_color,
        estimated_hours=course.estimated_hours,
        enrollment_count=course.enrollment_count,
        video_count=len(course.videos),
        created_at=course.created_at,
        videos=[VideoResponse.model_validate(video) for video in course.videos],
    )


def _build_slug(title: str) -> str:
    base_slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return base_slug or f"course-{uuid4().hex[:6]}"


def _unique_slug(db: Session, title: str, explicit_slug: str | None = None) -> str:
    candidate = _build_slug(explicit_slug or title)
    slug = candidate
    index = 2

    while db.query(Course).filter(Course.slug == slug).first():
        slug = f"{candidate}-{index}"
        index += 1

    return slug


def _save_video_file(video_file: UploadFile) -> str:
    extension = Path(video_file.filename or "").suffix.lower()
    if extension not in ALLOWED_VIDEO_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only MP4, WEBM, OGG, or MOV files are allowed",
        )

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid4().hex}{extension}"
    destination = UPLOAD_DIR / filename

    with destination.open("wb") as output:
        shutil.copyfileobj(video_file.file, output)

    return f"/uploads/videos/{filename}"


@router.get("/overview")
def admin_overview(
    db: Session = Depends(get_db),
    _: User = Depends(get_admin_user),
):
    return {
        "users": db.query(User).count(),
        "courses": db.query(Course).count(),
        "videos": db.query(Video).count(),
        "admins": db.query(User).filter(User.role == UserRole.admin).count(),
    }


@router.post("/courses", response_model=CourseDetail, status_code=status.HTTP_201_CREATED)
def create_course(
    course_data: CourseCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_admin_user),
):
    course = Course(
        slug=_unique_slug(db, course_data.title, course_data.slug),
        title=course_data.title,
        category=course_data.category,
        short_description=course_data.short_description,
        description=course_data.description,
        instructor_name=course_data.instructor_name,
        level=course_data.level,
        accent_color=course_data.accent_color,
        estimated_hours=course_data.estimated_hours,
        enrollment_count=course_data.enrollment_count,
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    return _course_payload(course)


@router.delete("/courses/{course_id}")
def delete_course(
    course_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_admin_user),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    for video in course.videos:
        if video.video_url and video.video_url.startswith("/uploads/videos/"):
            file_path = Path(__file__).resolve().parent.parent / video.video_url.lstrip("/")
            if file_path.exists():
                file_path.unlink()

    db.delete(course)
    db.commit()
    return {"message": "Course deleted"}


@router.post("/videos", response_model=VideoResponse, status_code=status.HTTP_201_CREATED)
def add_video_with_url(
    video_data: VideoCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_admin_user),
):
    course = db.query(Course).filter(Course.id == video_data.course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    new_video = Video(**video_data.model_dump())
    db.add(new_video)
    db.commit()
    db.refresh(new_video)
    return new_video


@router.post("/videos/upload", response_model=VideoResponse, status_code=status.HTTP_201_CREATED)
def upload_video_to_server(
    course_id: int = Form(...),
    title: str = Form(...),
    description: str | None = Form(default=None),
    duration: int | None = Form(default=None),
    position: int = Form(default=1),
    is_preview: bool = Form(default=False),
    video_file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(get_admin_user),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    if duration is not None and duration < 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Duration must be non-negative")

    video_path = _save_video_file(video_file)
    new_video = Video(
        course_id=course_id,
        title=title,
        description=description,
        video_url=video_path,
        duration=duration,
        position=position,
        is_preview=is_preview,
    )
    db.add(new_video)
    db.commit()
    db.refresh(new_video)
    return new_video


@router.delete("/videos/{video_id}")
def delete_video(
    video_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_admin_user),
):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")

    if video.video_url.startswith("/uploads/videos/"):
        file_path = Path(__file__).resolve().parent.parent / video.video_url.lstrip("/")
        if file_path.exists():
            file_path.unlink()

    db.delete(video)
    db.commit()
    return {"message": "Video deleted"}


@router.get("/users", response_model=List[UserResponse])
def list_all_users(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    _: User = Depends(get_admin_user),
):
    return db.query(User).offset(skip).limit(limit).all()


@router.put("/users/{user_id}", response_model=UserResponse)
def update_user_role(
    user_id: int,
    user_data: UserAdminUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_admin_user),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if user_data.role:
        try:
            target_role = UserRole(user_data.role)
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid role. Must be one of: {[role.value for role in UserRole]}",
            ) from error

        if user.role == UserRole.admin and target_role != UserRole.admin:
            admin_count = db.query(User).filter(User.role == UserRole.admin).count()
            if admin_count <= 1:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot demote the sole admin user in the system",
                )

        user.role = target_role

    db.commit()
    db.refresh(user)
    return user
