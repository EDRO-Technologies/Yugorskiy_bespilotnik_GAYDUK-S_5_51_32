from __future__ import annotations

from functools import lru_cache
from typing import Any, Iterable

from app.core.config import CONF_THRESHOLD, TARGET_CLASSES


def iou_rect(rect1: tuple[float, float, float, float], rect2: tuple[float, float, float, float]) -> float:
    x1, y1, w1, h1 = rect1
    x2, y2, w2, h2 = rect2

    xi1 = max(x1, x2)
    yi1 = max(y1, y2)
    xi2 = min(x1 + w1, x2 + w2)
    yi2 = min(y1 + h1, y2 + h2)

    inter = max(0.0, xi2 - xi1) * max(0.0, yi2 - yi1)
    area1 = w1 * h1
    area2 = w2 * h2
    union = area1 + area2 - inter

    return inter / union if union > 0 else 0.0


@lru_cache(maxsize=1)
def get_model() -> Any:
    import torch
    import ultralytics.nn.tasks
    from ultralytics import YOLO

    torch.serialization.add_safe_globals([ultralytics.nn.tasks.DetectionModel])
    return YOLO("yolov8n.pt")


def detect_parking_zones(image_bytes: bytes, zones: Iterable[dict[str, float]]) -> list[bool]:
    import cv2
    import numpy as np

    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

    zones = list(zones)
    if img is None:
        return [False] * len(zones)

    h, w = img.shape[:2]
    model = get_model()
    results = model(img, conf=CONF_THRESHOLD, classes=TARGET_CLASSES, verbose=False)

    car_rects: list[tuple[float, float, float, float]] = []
    if results and results[0].boxes is not None:
        for box in results[0].boxes:
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            car_rects.append((x1, y1, x2 - x1, y2 - y1))

    occupied: list[bool] = []
    for zone in zones:
        zx = zone["x"] * w
        zy = zone["y"] * h
        zw = zone["w"] * w
        zh = zone["h"] * h
        zone_rect = (zx, zy, zw, zh)
        occupied.append(any(iou_rect(car, zone_rect) > 0.3 for car in car_rects))

    return occupied
