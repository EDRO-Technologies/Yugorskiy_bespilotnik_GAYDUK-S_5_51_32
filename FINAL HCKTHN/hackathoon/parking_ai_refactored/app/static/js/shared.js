window.ParkingAI = {
    async fetchJson(url, options = {}) {
        const response = await fetch(url, options);
        if (!response.ok) {
            const text = await response.text();
            throw new Error(text || `HTTP ${response.status}`);
        }
        return response.json();
    },

    formatCoord(value) {
        return Number(value).toFixed(6);
    },

    createCameraCard(camera, onClick) {
        const card = document.createElement("div");
        card.className = "camera-card";
        card.innerHTML = `
            <div class="camera-name">${camera.name}</div>
            <div class="camera-coord">${ParkingAI.formatCoord(camera.lat)}, ${ParkingAI.formatCoord(camera.lon)}</div>
        `;
        card.addEventListener("click", onClick);
        return card;
    },

    renderCameraList(container, cameras, onClick) {
        container.innerHTML = "";
        if (!cameras.length) {
            const empty = document.createElement("div");
            empty.className = "camera-empty";
            empty.textContent = "Камеры не найдены.";
            container.appendChild(empty);
            return;
        }

        cameras.forEach((camera) => {
            container.appendChild(ParkingAI.createCameraCard(camera, () => onClick(camera)));
        });
    },

    buildStatsMarkup(total, free, occupied) {
        return `
            <div class="stats-box">
                <div class="stat-item">
                    <strong>${total}</strong>
                    <span>Всего зон</span>
                </div>
                <div class="stat-item">
                    <strong>${free}</strong>
                    <span>Свободно</span>
                </div>
                <div class="stat-item">
                    <strong>${occupied}</strong>
                    <span>Занято</span>
                </div>
            </div>
        `;
    },

    buildVideoPopup(camera, extraButtonsHtml = "") {
        return `
            <div class="popup-card">
                <div class="popup-title">${camera.name}</div>
                <div class="video-shell">
                    <video id="v-${camera.id}" controls autoplay muted playsinline></video>
                </div>
                <div id="stats-${camera.id}">${ParkingAI.buildStatsMarkup(0, 0, 0)}</div>
                ${extraButtonsHtml ? `<div class="popup-actions">${extraButtonsHtml}</div>` : ""}
            </div>
        `;
    },

    createHlsPlayer(video, streamUrl) {
        if (window.Hls && Hls.isSupported()) {
            const hls = new Hls();
            hls.loadSource(streamUrl);
            hls.attachMedia(video);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                video.play().catch(() => {});
            });
            return { type: "hls", hls };
        }

        if (video.canPlayType("application/vnd.apple.mpegurl")) {
            video.src = streamUrl;
            video.play().catch(() => {});
            return { type: "native", hls: null };
        }

        return { type: "none", hls: null };
    },

    ensureOverlay(videoShell, video) {
        let overlay = videoShell.querySelector("canvas");
        if (!overlay) {
            overlay = document.createElement("canvas");
            overlay.style.position = "absolute";
            overlay.style.inset = "0";
            overlay.style.width = "100%";
            overlay.style.height = "100%";
            overlay.style.pointerEvents = "none";
            videoShell.appendChild(overlay);
        }

        if (video.videoWidth && video.videoHeight) {
            overlay.width = video.videoWidth;
            overlay.height = video.videoHeight;
        }

        return overlay;
    },

    async captureVideoFrame(video) {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg"));
        return blob;
    },

    drawZoneOverlay(overlayCanvas, zones, statusMap) {
        const ctx = overlayCanvas.getContext("2d");
        ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

        zones.forEach((zone) => {
            const x = zone.x * overlayCanvas.width;
            const y = zone.y * overlayCanvas.height;
            const w = zone.w * overlayCanvas.width;
            const h = zone.h * overlayCanvas.height;
            const occupied = Boolean(statusMap[zone.id]);

            ctx.strokeStyle = occupied ? "red" : "green";
            ctx.fillStyle = occupied ? "rgba(255, 0, 0, 0.28)" : "rgba(0, 255, 0, 0.22)";
            ctx.lineWidth = 3;
            ctx.strokeRect(x, y, w, h);
            ctx.fillRect(x, y, w, h);
        });
    },
};
