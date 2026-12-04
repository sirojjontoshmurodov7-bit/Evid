from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import CORS_ORIGINS, SEED_DEMO_DATA
from app.database import Base, SessionLocal, engine
from app.models.course import Course  # noqa: F401
from app.models.progress import Progress  # noqa: F401
from app.models.user import User  # noqa: F401
from app.models.video import Video  # noqa: F401
from app.routers import admin, auth, courses, progress, videos
from app.seed import seed_database


APP_DIR = Path(__file__).resolve().parent
STATIC_DIR = APP_DIR / "static"
UPLOAD_DIR = APP_DIR / "uploads"
INDEX_FILE = STATIC_DIR / "index.html"


@asynccontextmanager
async def lifespan(_: FastAPI):
    STATIC_DIR.mkdir(parents=True, exist_ok=True)
    (UPLOAD_DIR / "videos").mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)

    if SEED_DEMO_DATA:
        with SessionLocal() as db:
            seed_database(db)

    yield


app = FastAPI(
    title="EViD",
    version="1.0.0",
    summary="Smart online video learning platform",
    lifespan=lifespan,
)

# The frontend is served from this app, so CORS is only needed for other
# origins listed in CORS_ORIGINS. Auth uses a Bearer header, not cookies.
if CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

app.include_router(auth.router)
app.include_router(courses.router)
app.include_router(videos.router)
app.include_router(progress.router)
app.include_router(admin.router)

app.mount("/assets", StaticFiles(directory=STATIC_DIR), name="assets")
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.get("/health", tags=["System"])
def health_check():
    return {"status": "ok", "product": "EViD"}


@app.get("/api/meta", tags=["System"])
def app_meta():
    """Public flags the frontend needs before login."""
    return {"demo_mode": SEED_DEMO_DATA}


@app.get("/", include_in_schema=False)
def serve_index():
    return FileResponse(INDEX_FILE)


@app.get("/{full_path:path}", include_in_schema=False)
def spa_fallback(full_path: str):
    if full_path.startswith(("api", "assets", "uploads", "docs", "redoc", "health", "openapi")):
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(INDEX_FILE)
