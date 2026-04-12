from fastapi import APIRouter
from fastapi.responses import FileResponse

from app.core.config import TEMPLATES_DIR

router = APIRouter(tags=["pages"])


@router.get("/", include_in_schema=False)
async def user_map():
    return FileResponse(TEMPLATES_DIR / "user.html")


@router.get("/admin", include_in_schema=False)
async def admin_map():
    return FileResponse(TEMPLATES_DIR / "admin.html")
