from pydantic import BaseModel


class ZoneIn(BaseModel):
    x: float
    y: float
    w: float
    h: float
