import re


def build_proxy_target_url(stream_url: str, path: str) -> str:
    base_url = stream_url.rstrip("/")
    base_dir = re.sub(r"/[^/]+\.m3u8(\?.*)?$", "", base_url)
    full_url = f"{base_dir}/{path}"

    if path == "stream.m3u8":
        query = stream_url.split("?", 1)[1] if "?" in stream_url else ""
        if query:
            full_url += f"?{query}"

    return full_url
