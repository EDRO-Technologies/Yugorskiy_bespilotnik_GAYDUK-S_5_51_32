from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.deps import get_db
from app.models import Camera
from app.services.hls import build_proxy_target_url

router = APIRouter(tags=["proxy"])


@router.get("/proxy/hls/{camera_id}/{path:path}")
async def proxy_hls(camera_id: int, path: str, request: Request, db: Session = Depends(get_db)):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        return Response("Camera not found", status_code=404)

    full_url = build_proxy_target_url(camera.stream_url, path)

    try:
        resp = await request.app.state.http_client.get(full_url)
        headers = dict(resp.headers)
        headers["Access-Control-Allow-Origin"] = "*"
        headers.pop("content-encoding", None)
        return StreamingResponse(
            resp.aiter_bytes(),
            status_code=resp.status_code,
            headers=headers,
        )
    except Exception as exc:
        return Response(str(exc), status_code=500)
