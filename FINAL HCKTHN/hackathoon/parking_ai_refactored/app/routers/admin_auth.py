from fastapi import APIRouter, Body, Cookie, HTTPException, Response

from app.core.config import ADMIN_PASSWORD, ADMIN_TOKEN, ADMIN_USERNAME

router = APIRouter(prefix="/admin", tags=["admin-auth"])


@router.post("/login")
def admin_login(response: Response, data: dict = Body(...)):
    if data.get("username") == ADMIN_USERNAME and data.get("password") == ADMIN_PASSWORD:
        response.set_cookie(key="admin_token", value=ADMIN_TOKEN, httponly=True)
        return {"success": True}

    raise HTTPException(status_code=401, detail="Invalid credentials")


@router.post("/logout")
def admin_logout(response: Response):
    response.delete_cookie("admin_token")
    return {"success": True}


@router.get("/check")
def admin_check(admin_token: str | None = Cookie(default=None)):
    return {"logged_in": admin_token == ADMIN_TOKEN}
