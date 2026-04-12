from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import STATIC_DIR
from app.db import Base, SessionLocal, engine
from app.routers.admin_auth import router as admin_auth_router
from app.routers.api import router as api_router
from app.routers.pages import router as pages_router
from app.routers.proxy import router as proxy_router
from app.services.bootstrap import add_default_cameras


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        add_default_cameras(db)
    finally:
        db.close()

    app.state.http_client = httpx.AsyncClient(timeout=30.0)

    try:
        yield
    finally:
        await app.state.http_client.aclose()


def create_app() -> FastAPI:
    application = FastAPI(title="Parking AI", lifespan=lifespan)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

    application.include_router(admin_auth_router)
    application.include_router(proxy_router)
    application.include_router(api_router)
    application.include_router(pages_router)

    return application


app = create_app()
