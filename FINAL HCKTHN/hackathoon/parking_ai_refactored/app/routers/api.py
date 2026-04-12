from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.deps import get_db
from app.models import Camera, ParkingZone
from app.schemas import ZoneIn
from app.services.detection import detect_parking_zones
from app.state import latest_status

router = APIRouter(prefix="/api", tags=["api"])


@router.get("/cameras")
def get_cameras(db: Session = Depends(get_db)):
    return [
        {
            "id": camera.id,
            "name": camera.name,
            "lat": camera.latitude,
            "lon": camera.longitude,
            "stream_url": camera.stream_url,
        }
        for camera in db.query(Camera).all()
    ]


@router.post("/cameras")
def create_camera(data: dict[str, Any], db: Session = Depends(get_db)):
    name = data.get("name")
    stream_url = data.get("stream_url")
    lat = data.get("lat")
    lon = data.get("lon")

    if not name or not stream_url or lat is None or lon is None:
        raise HTTPException(status_code=400, detail="Missing fields")

    camera = Camera(
        name=name,
        stream_url=stream_url,
        latitude=lat,
        longitude=lon,
    )
    db.add(camera)
    db.commit()
    db.refresh(camera)

    return {"id": camera.id}


@router.delete("/cameras/{camera_id}")
def delete_camera(camera_id: int, db: Session = Depends(get_db)):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Not found")

    db.query(ParkingZone).filter(ParkingZone.camera_id == camera_id).delete()
    db.delete(camera)
    db.commit()

    return {"status": "ok"}


@router.get("/cameras/{camera_id}/zones")
def get_zones(camera_id: int, db: Session = Depends(get_db)):
    zones = db.query(ParkingZone).filter(ParkingZone.camera_id == camera_id).all()
    return [{"id": z.id, "x": z.x, "y": z.y, "w": z.w, "h": z.h} for z in zones]


@router.put("/cameras/{camera_id}/zones")
def replace_zones(camera_id: int, zones: list[ZoneIn], db: Session = Depends(get_db)):
    db.query(ParkingZone).filter(ParkingZone.camera_id == camera_id).delete()

    for zone in zones:
        db.add(
            ParkingZone(
                camera_id=camera_id,
                x=zone.x,
                y=zone.y,
                w=zone.w,
                h=zone.h,
            )
        )

    db.commit()
    return {"status": "ok"}


@router.post("/detect/{camera_id}")
async def detect(camera_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    zones = db.query(ParkingZone).filter(ParkingZone.camera_id == camera_id).all()
    if not zones:
        return {"occupied": []}

    contents = await file.read()
    occupancy = detect_parking_zones(
        contents,
        [{"x": z.x, "y": z.y, "w": z.w, "h": z.h} for z in zones],
    )

    for index, zone in enumerate(zones):
        latest_status[f"{camera_id}_{zone.id}"] = occupancy[index]

    return {"occupied": occupancy}


@router.get("/zones-status")
def get_status(camera_id: int, db: Session = Depends(get_db)):
    zones = db.query(ParkingZone).filter(ParkingZone.camera_id == camera_id).all()
    return [
        {
            "id": zone.id,
            "occupied": latest_status.get(f"{camera_id}_{zone.id}", False),
        }
        for zone in zones
    ]
