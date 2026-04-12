from sqlalchemy.orm import Session

from app.core.config import DEFAULT_CAMERAS
from app.models import Camera


def add_default_cameras(db: Session) -> None:
    for item in DEFAULT_CAMERAS:
        exists = db.query(Camera).filter(Camera.name == item["name"]).first()
        if exists:
            continue

        db.add(
            Camera(
                name=item["name"],
                stream_url=item["stream_url"],
                latitude=item["lat"],
                longitude=item["lon"],
            )
        )

    db.commit()
