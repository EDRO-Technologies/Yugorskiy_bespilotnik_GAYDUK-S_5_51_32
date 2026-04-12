document.addEventListener("DOMContentLoaded", () => {
    const {
        fetchJson,
        renderCameraList,
        buildVideoPopup,
        createHlsPlayer,
        ensureOverlay,
        captureVideoFrame,
        drawZoneOverlay,
    } = window.ParkingAI;

    const loginOverlay = document.getElementById("loginOverlay");
    const mainUI = document.getElementById("mainUI");
    const loginBtn = document.getElementById("loginBtn");
    const loginError = document.getElementById("loginError");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");

    const zoneEditorModal = document.getElementById("zoneEditorModal");
    const zoneCanvas = document.getElementById("zoneCanvas");
    const zoneCtx = zoneCanvas.getContext("2d");
    const saveZonesBtn = document.getElementById("saveZonesBtn");
    const clearZonesBtn = document.getElementById("clearZonesBtn");
    const closeModalBtn = document.getElementById("closeModalBtn");

    let map = null;
    const markers = {};
    const popupState = {};

    let currentEditingCameraId = null;
    let currentZones = [];
    let originalFrameData = null;
    let drawing = false;
    let startX = 0;
    let startY = 0;
    let tempRect = null;

    async function checkLogin() {
        try {
            const data = await fetchJson("/admin/check");
            if (data.logged_in) {
                loginOverlay.classList.add("hidden");
                mainUI.classList.remove("hidden");
                await initMapAndCameras();
            }
        } catch (error) {
            console.error(error);
        }
    }

    async function login() {
        loginError.textContent = "";

        try {
            const response = await fetch("/admin/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: usernameInput.value,
                    password: passwordInput.value,
                }),
            });

            if (!response.ok) {
                loginError.textContent = "Неверный логин или пароль";
                return;
            }

            loginOverlay.classList.add("hidden");
            mainUI.classList.remove("hidden");
            await initMapAndCameras();
        } catch (error) {
            console.error(error);
            loginError.textContent = "Ошибка авторизации";
        }
    }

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

    async function detectAndRender(camera, video, overlayCanvas) {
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

        overlayCanvas.width = video.videoWidth;
        overlayCanvas.height = video.videoHeight;

        const statusMap = {};
        status.forEach((item) => {
            statusMap[item.id] = item.occupied;
        });

        drawZoneOverlay(overlayCanvas, zones, statusMap);
    }

    function buildAdminButtons(cameraId) {
        return `
            <button id="editBtn-${cameraId}" class="action-button">Редактировать зоны</button>
            <button id="detectBtn-${cameraId}" class="secondary-action">Определить занятость</button>
        `;
    }

    function attachPopupBehavior(camera, marker) {
        marker.on("popupopen", async () => {
            cleanupCameraState(camera.id);

            const video = document.getElementById(`v-${camera.id}`);
            const videoShell = video.closest(".video-shell");
            const overlayCanvas = ensureOverlay(videoShell, video);
            const editBtn = document.getElementById(`editBtn-${camera.id}`);
            const detectBtn = document.getElementById(`detectBtn-${camera.id}`);
            const streamUrl = `/proxy/hls/${camera.id}/stream.m3u8`;
            const hlsInstance = createHlsPlayer(video, streamUrl);

            const run = async () => {
                try {
                    await detectAndRender(camera, video, overlayCanvas);
                } catch (error) {
                    console.error(error);
                }
            };

            editBtn.addEventListener("click", () => openEditor(camera.id));
            detectBtn.addEventListener("click", run);

            if (video.videoWidth) {
                await run();
            } else {
                video.addEventListener("loadedmetadata", run, { once: true });
            }

            const intervalId = setInterval(run, 5000);
            popupState[camera.id] = { intervalId, hlsInstance };
        });

        marker.on("popupclose", () => {
            cleanupCameraState(camera.id);
        });
    }

    async function initMapAndCameras() {
        if (map) {
            return;
        }

        map = L.map("map").setView([61.235072, 73.399177], 13);
        L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
            attribution: "OSM",
        }).addTo(map);

        try {
            const cameras = await fetchJson("/api/cameras");
            const cameraList = document.getElementById("cameraList");

            renderCameraList(cameraList, cameras, (camera) => {
                map.setView([camera.lat, camera.lon], 18);
                markers[camera.id]?.openPopup();
            });

            cameras.forEach((camera) => {
                const marker = L.marker([camera.lat, camera.lon]).addTo(map);
                marker.bindPopup(buildVideoPopup(camera, buildAdminButtons(camera.id)));
                attachPopupBehavior(camera, marker);
                markers[camera.id] = marker;
            });
        } catch (error) {
            console.error(error);
            document.getElementById("cameraList").innerHTML = '<div class="camera-empty">Не удалось загрузить камеры.</div>';
        }
    }

    async function loadFrameForEditor(cameraId) {
        const proxyUrl = `/proxy/hls/${cameraId}/stream.m3u8`;
        const video = document.createElement("video");
        video.muted = true;
        video.autoplay = true;
        video.playsInline = true;
        video.crossOrigin = "anonymous";

        return new Promise((resolve, reject) => {
            const cleanup = (hls) => {
                if (hls) {
                    hls.destroy();
                }
                video.pause();
            };

            const onLoaded = (hls = null) => {
                if (!video.videoWidth || !video.videoHeight) {
                    cleanup(hls);
                    reject("Видео недоступно");
                    return;
                }

                zoneCanvas.width = video.videoWidth;
                zoneCanvas.height = video.videoHeight;
                zoneCtx.drawImage(video, 0, 0, zoneCanvas.width, zoneCanvas.height);
                cleanup(hls);
                resolve();
            };

            if (window.Hls && Hls.isSupported()) {
                const hls = new Hls();
                hls.loadSource(proxyUrl);
                hls.attachMedia(video);
                hls.on(Hls.Events.MANIFEST_PARSED, () => {
                    video.play().catch(() => {});
                });
                video.addEventListener("loadeddata", () => onLoaded(hls), { once: true });
                hls.on(Hls.Events.ERROR, (_, data) => {
                    cleanup(hls);
                    reject(data?.details || "Ошибка HLS");
                });
                return;
            }

            if (video.canPlayType("application/vnd.apple.mpegurl")) {
                video.src = proxyUrl;
                video.addEventListener("loadedmetadata", () => onLoaded(null), { once: true });
                return;
            }

            reject("HLS not supported");
        });
    }

    function drawZones() {
        if (!originalFrameData) {
            return;
        }

        zoneCtx.putImageData(originalFrameData, 0, 0);

        currentZones.forEach((zone) => {
            const x = zone.x * zoneCanvas.width;
            const y = zone.y * zoneCanvas.height;
            const w = zone.w * zoneCanvas.width;
            const h = zone.h * zoneCanvas.height;

            zoneCtx.strokeStyle = "#ffcc00";
            zoneCtx.fillStyle = "rgba(255, 204, 0, 0.24)";
            zoneCtx.lineWidth = 3;
            zoneCtx.strokeRect(x, y, w, h);
            zoneCtx.fillRect(x, y, w, h);
        });
    }

    function redrawWithTemp() {
        drawZones();

        if (!tempRect) {
            return;
        }

        zoneCtx.strokeStyle = "#4da3ff";
        zoneCtx.lineWidth = 2;
        zoneCtx.strokeRect(tempRect.x, tempRect.y, tempRect.w, tempRect.h);
    }

    async function loadZones(cameraId) {
        const zones = await fetchJson(`/api/cameras/${cameraId}/zones`);
        currentZones = zones.map((zone) => ({
            x: zone.x,
            y: zone.y,
            w: zone.w,
            h: zone.h,
        }));
        drawZones();
    }

    async function saveZones(cameraId) {
        const payload = currentZones.map((zone) => ({
            x: zone.x,
            y: zone.y,
            w: zone.w,
            h: zone.h,
        }));

        const response = await fetch(`/api/cameras/${cameraId}/zones`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            throw new Error("Ошибка сохранения");
        }
    }

    async function openEditor(cameraId) {
        currentEditingCameraId = cameraId;
        zoneEditorModal.style.display = "flex";

        try {
            await loadFrameForEditor(cameraId);
            originalFrameData = zoneCtx.getImageData(0, 0, zoneCanvas.width, zoneCanvas.height);
            await loadZones(cameraId);
        } catch (error) {
            alert(`Не удалось загрузить кадр: ${error}`);
            closeEditor();
        }
    }

    function closeEditor() {
        zoneEditorModal.style.display = "none";
        currentEditingCameraId = null;
        tempRect = null;
    }

    function clearAllZones() {
        currentZones = [];
        drawZones();
    }

    function getMouseCoord(event) {
        const rect = zoneCanvas.getBoundingClientRect();
        const scaleX = zoneCanvas.width / rect.width;
        const scaleY = zoneCanvas.height / rect.height;

        const clientX = event.touches ? event.touches[0].clientX : event.clientX;
        const clientY = event.touches ? event.touches[0].clientY : event.clientY;

        return {
            x: Math.min(Math.max(0, (clientX - rect.left) * scaleX), zoneCanvas.width),
            y: Math.min(Math.max(0, (clientY - rect.top) * scaleY), zoneCanvas.height),
        };
    }

    zoneCanvas.addEventListener("mousedown", (event) => {
        event.preventDefault();
        const { x, y } = getMouseCoord(event);
        startX = x;
        startY = y;
        drawing = true;
        tempRect = null;
    });

    zoneCanvas.addEventListener("mousemove", (event) => {
        if (!drawing) {
            return;
        }

        const { x, y } = getMouseCoord(event);
        tempRect = {
            x: Math.min(startX, x),
            y: Math.min(startY, y),
            w: Math.abs(x - startX),
            h: Math.abs(y - startY),
        };

        redrawWithTemp();
    });

    zoneCanvas.addEventListener("mouseup", () => {
        if (!drawing) {
            return;
        }

        drawing = false;

        if (tempRect && tempRect.w > 5 && tempRect.h > 5) {
            currentZones.push({
                x: tempRect.x / zoneCanvas.width,
                y: tempRect.y / zoneCanvas.height,
                w: tempRect.w / zoneCanvas.width,
                h: tempRect.h / zoneCanvas.height,
            });
        }

        tempRect = null;
        drawZones();
    });

    zoneCanvas.addEventListener("click", (event) => {
        const { x, y } = getMouseCoord(event);

        for (let index = currentZones.length - 1; index >= 0; index -= 1) {
            const zone = currentZones[index];
            const zx = zone.x * zoneCanvas.width;
            const zy = zone.y * zoneCanvas.height;
            const zw = zone.w * zoneCanvas.width;
            const zh = zone.h * zoneCanvas.height;

            if (x >= zx && x <= zx + zw && y >= zy && y <= zy + zh) {
                currentZones.splice(index, 1);
                drawZones();
                break;
            }
        }
    });

    loginBtn.addEventListener("click", login);
    passwordInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            login();
        }
    });

    saveZonesBtn.addEventListener("click", async () => {
        if (!currentEditingCameraId) {
            return;
        }

        try {
            await saveZones(currentEditingCameraId);
            closeEditor();
            alert("Зоны сохранены");
        } catch (error) {
            console.error(error);
            alert("Ошибка сохранения");
        }
    });

    clearZonesBtn.addEventListener("click", clearAllZones);
    closeModalBtn.addEventListener("click", closeEditor);

    checkLogin();
});
