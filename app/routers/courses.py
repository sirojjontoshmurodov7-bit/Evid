from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.auth.dependencies import get_optional_user
from app.database import get_db
from app.models.course import Course
from app.models.user import User
from app.schemas.course import CourseDetail, CourseSummary
from app.serializers import serialize_course_detail, serialize_course_summary


router = APIRouter(prefix="/api/courses", tags=["Courses"])


@router.get("/", response_model=List[CourseSummary])
def list_courses(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    courses = (
        db.query(Course)
        .options(selectinload(Course.videos))
        .order_by(Course.category.asc(), Course.title.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [serialize_course_summary(course) for course in courses]


@router.get("/{course_id}", response_model=CourseDetail)
def get_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    course = (
        db.query(Course)
        .options(selectinload(Course.videos))
        .filter(Course.id == course_id)
        .first()
    )
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
    return serialize_course_detail(course, can_watch_all=current_user is not None)
