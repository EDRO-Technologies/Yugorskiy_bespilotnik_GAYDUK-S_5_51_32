document.addEventListener("DOMContentLoaded", async () => {
    const { fetchJson, renderCameraList, buildVideoPopup, buildStatsMarkup, createHlsPlayer, ensureOverlay, captureVideoFrame, drawZoneOverlay } = window.ParkingAI;

    const map = L.map("map").setView([61.235072, 73.399177], 13);
    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
        attribution: "OSM",
    }).addTo(map);

    const markers = {};
    const popupState = {};

    function cleanupCameraState(cameraId) {
        const state = popupState[cameraId];
        if (!state) {
            return;
        }

        if (state.intervalId) {
            clearInterval(state.intervalId);
        }

        if (state.hlsInstance?.hls) {
            state.hlsInstance.hls.destroy();
        }

        delete popupState[cameraId];
    }

    async function refreshOccupancy(camera, video, overlayCanvas) {
        if (!video.videoWidth || !video.videoHeight) {
            return;
        }

        const blob = await captureVideoFrame(video);
        if (!blob) {
            return;
        }

        const formData = new FormData();
        formData.append("file", blob, "frame.jpg");
        await fetch(`/api/detect/${camera.id}`, {
            method: "POST",
            body: formData,
        });

        const [zones, status] = await Promise.all([
            fetchJson(`/api/cameras/${camera.id}/zones`),
            fetchJson(`/api/zones-status?camera_id=${camera.id}`),
        ]);

        const total = zones.length;
        const occupied = status.filter((item) => item.occupied).length;
        const free = total - occupied;

        const statsNode = document.getElementById(`stats-${camera.id}`);
        if (statsNode) {
            statsNode.innerHTML = buildStatsMarkup(total, free, occupied);
        }

        overlayCanvas.width = video.videoWidth;
        overlayCanvas.height = video.videoHeight;

        const statusMap = {};
        status.forEach((item) => {
            statusMap[item.id] = item.occupied;
        });

        drawZoneOverlay(overlayCanvas, zones, statusMap);
    }

    function attachPopupBehavior(camera, marker) {
        marker.on("popupopen", async () => {
            cleanupCameraState(camera.id);

            const video = document.getElementById(`v-${camera.id}`);
            const videoShell = video.closest(".video-shell");
            const overlayCanvas = ensureOverlay(videoShell, video);
            const streamUrl = `/proxy/hls/${camera.id}/stream.m3u8`;
            const hlsInstance = createHlsPlayer(video, streamUrl);

            const run = async () => {
                try {
                    await refreshOccupancy(camera, video, overlayCanvas);
                } catch (error) {
                    console.error(error);
                }
            };

            const onReady = async () => {
                await run();
            };

            if (video.videoWidth) {
                await run();
            } else {
                video.addEventListener("loadedmetadata", onReady, { once: true });
            }

            const intervalId = setInterval(run, 5000);
            popupState[camera.id] = { intervalId, hlsInstance };
        });

        marker.on("popupclose", () => {
            cleanupCameraState(camera.id);
        });
    }

    try {
        const cameras = await fetchJson("/api/cameras");
        const cameraList = document.getElementById("cameraList");

        renderCameraList(cameraList, cameras, (camera) => {
            map.setView([camera.lat, camera.lon], 18);
            markers[camera.id]?.openPopup();
        });

        cameras.forEach((camera) => {
            const marker = L.marker([camera.lat, camera.lon]).addTo(map);
            marker.bindPopup(buildVideoPopup(camera));
            attachPopupBehavior(camera, marker);
            markers[camera.id] = marker;
        });
    } catch (error) {
        console.error(error);
        document.getElementById("cameraList").innerHTML = '<div class="camera-empty">Не удалось загрузить камеры.</div>';
    }
});
