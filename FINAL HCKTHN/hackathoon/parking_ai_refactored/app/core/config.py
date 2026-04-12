from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
APP_DIR = BASE_DIR / "app"
STATIC_DIR = APP_DIR / "static"
TEMPLATES_DIR = APP_DIR / "templates"

DATABASE_URL = "sqlite:///./parking.db"

ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "admin"
ADMIN_TOKEN = "secret_admin_token"

TARGET_CLASSES = [2, 3, 5, 7]
CONF_THRESHOLD = 0.03

DEFAULT_CAMERAS = [
    {
        "name": "Гагарина 12",
        "stream_url": "https://srt.video-sever.ru:850/stream/Gagarina-12_cam-10/stream.m3u8?key=sps861193Dqw",
        "lat": 61.235072,
        "lon": 73.399177,
    },
    {
        "name": "Захарова 12/1",
        "stream_url": "https://srt.video-sever.ru:850/stream/Zaharova-12-1_cam-9/stream.m3u8?key=sps861193Dqw",
        "lat": 61.247721,
        "lon": 73.462553,
    },
    {
        "name": "Монтажников, 7",
        "stream_url": "https://srt.video-sever.ru:850/stream/Montazhnikov-7_cam-3/stream.m3u8?key=sps861193Dqw",
        "lat": 61.251334,
        "lon": 73.512913,
    },
    {
        "name": "Крылова 32",
        "stream_url": "https://srt.video-sever.ru:850/stream/Krylova-32_cam-19/stream.m3u8?key=sps861193Dqw",
        "lat": 61.285541,
        "lon": 73.352914,
    },
]
