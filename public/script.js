const socket = io();

// UI Elements
const els = {
    // Top Bar
    connStatus: document.getElementById('connection-status'),

    // Feature Grid
    rssiVal: document.getElementById('rssi-val'),
    stdVal: document.getElementById('std-val'),
    ppVal: document.getElementById('pp-val'),
    miiVal: document.getElementById('mii-val'),

    // Status
    motionStatus: document.getElementById('motion-status'),
    intensityTag: document.getElementById('intensity-tag'),

    // Visuals
    alertOverlay: document.getElementById('alert-overlay'),
    emitter: document.getElementById('core-emitter'),
    radar: document.querySelector('.radar-ui'),
    blipsContainer: document.getElementById('radar-blips'),

    // Controls
    threshInput: document.getElementById('thresholdEnv'),
    threshDisplay: document.getElementById('thresholdDisplay'),

    // Graphs
    signalChart: document.getElementById('signalChart').getContext('2d'),
    heatmap: document.getElementById('heatmapCanvas').getContext('2d')
};

// State
let isMotionActive = false;
let warningTimeout = null;
let heatmapHistory = [];
const MAX_HEATMAP = 200;

// Chart init
Chart.defaults.color = '#444';
Chart.defaults.font.family = '"JetBrains Mono", monospace';

const signalChart = new Chart(els.signalChart, {
    type: 'line',
    data: {
        labels: Array(50).fill(''),
        datasets: [{
            label: 'Motion Intensity (MII)',
            data: Array(50).fill(0),
            borderColor: '#00E5FF',
            backgroundColor: (context) => {
                const ctx = context.chart.ctx;
                const gradient = ctx.createLinearGradient(0, 0, 0, 200);
                gradient.addColorStop(0, 'rgba(0, 229, 255, 0.4)');
                gradient.addColorStop(1, 'rgba(0, 229, 255, 0)');
                return gradient;
            },
            borderWidth: 2,
            tension: 0.4,
            fill: true,
            pointRadius: 0
        }]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: {
            x: { display: false },
            y: {
                beginAtZero: true,
                suggestedMax: 5,
                grid: { color: '#222' },
                ticks: { color: '#666' }
            }
        },
        plugins: { legend: { display: false } }
    }
});


// Logic

els.threshInput.addEventListener('input', (e) => {
    const val = e.target.value;
    els.threshDisplay.innerText = Number(val).toFixed(1);
    socket.emit('updateConfig', { threshold: val });
});

function drawHeatmap() {
    const w = els.heatmap.canvas.width;
    const h = els.heatmap.canvas.height;
    const ctx = els.heatmap;
    ctx.clearRect(0, 0, w, h);

    const barW = w / MAX_HEATMAP;

    heatmapHistory.forEach((val, i) => {
        // Color mapping for MII
        // 0-2: Blue/Cyan
        // 2-5: Green/Yellow
        // 5+: Red/White

        let r, g, b;
        if (val < 2.0) {
            r = 0; g = Math.floor(val * 100); b = 100 + Math.floor(val * 50);
        } else if (val < 5.0) {
            const ratio = (val - 2) / 3;
            r = Math.floor(ratio * 255);
            g = 255;
            b = 0;
        } else {
            const ratio = Math.min(1, (val - 5) / 5);
            r = 255;
            g = 255 - Math.floor(ratio * 255);
            b = Math.floor(ratio * 255);
        }

        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(i * barW, 0, barW + 1, h);
    });
}

function spawnBlip(intensity) {
    if (intensity < 1.0) return; // Ignore noise

    // Number of blips depends on intensity
    const count = Math.min(5, Math.floor(intensity / 1.5));

    for (let i = 0; i < count; i++) {
        const blip = document.createElement('div');
        blip.classList.add('blip');

        // Intensity determines class
        if (intensity > 5.0) blip.classList.add('strong');
        else if (intensity < 2.5) blip.classList.add('weak');

        // Random Position (Polar coords)
        const angle = Math.random() * 2 * Math.PI;

        // Distance from center:
        // We simulate that "higher intensity" = "closer to sensor" or just random spread?
        // Let's do random spread within the circle (radius 0 to 50%)
        // The container is 100% width/height. Center is 50%, 50%
        // Radius of radar is roughly 45% of container size
        const r = Math.random() * 40; // 0% to 40%

        const x = 50 + (r * Math.cos(angle));
        const y = 50 + (r * Math.sin(angle));

        blip.style.left = `${x}%`;
        blip.style.top = `${y}%`;

        els.blipsContainer.appendChild(blip);

        // Auto remove after animation
        setTimeout(() => {
            blip.remove();
        }, 1000);
    }
}


function updateVisuals(data) {
    // 1. Update Features
    els.rssiVal.innerText = data.current;

    if (data.features) {
        els.stdVal.innerText = data.features.stdDev;
        els.ppVal.innerText = data.features.peakToPeak;
    }

    els.miiVal.innerText = data.motionIntensity.toFixed(2);
    els.intensityTag.innerText = `INTENSITY: ${data.motionIntensity.toFixed(1)}`;

    // 2. Motion Warning Logic
    // Also Spawn Blips based on raw intensity regardless of threshold
    spawnBlip(data.motionIntensity);

    if (data.motion) {
        if (!isMotionActive) {
            isMotionActive = true;
            // Trip warning
            els.alertOverlay.classList.add('active');
            els.motionStatus.innerText = "THREAT DETECTED";
            els.motionStatus.classList.remove('safe');
            els.motionStatus.classList.add('danger');

            els.emitter.style.backgroundColor = '#FF2A2A';
            els.emitter.style.boxShadow = '0 0 60px #FF2A2A';
            els.emitter.style.transform = 'translate(-50%, -50%) scale(2.0)';
        }

        // Refresh timeout
        if (warningTimeout) clearTimeout(warningTimeout);
        warningTimeout = setTimeout(() => {
            isMotionActive = false;
            els.alertOverlay.classList.remove('active');
            els.motionStatus.innerText = "CLEAR";
            els.motionStatus.classList.remove('danger');
            els.motionStatus.classList.add('safe');

            els.emitter.style.backgroundColor = '#00E5FF';
            els.emitter.style.boxShadow = '0 0 20px #00E5FF';
            els.emitter.style.transform = 'translate(-50%, -50%) scale(1)';
        }, 1200);

    }

    // 3. Update Graphs
    const ds = signalChart.data.datasets[0].data;
    ds.shift();
    ds.push(data.motionIntensity);
    signalChart.update();

    if (heatmapHistory.length >= MAX_HEATMAP) heatmapHistory.shift();
    heatmapHistory.push(data.motionIntensity);
    drawHeatmap();
}

// Socket Events
socket.on('connect', () => {
    els.connStatus.innerText = "ONLINE";
    els.connStatus.style.color = "#00FF9D";
});
socket.on('disconnect', () => {
    els.connStatus.innerText = "LOST";
    els.connStatus.style.color = "#FF2A2A";
});
socket.on('config', (cfg) => {
    if (cfg.threshold) {
        els.threshInput.value = cfg.threshold;
        els.threshDisplay.innerText = Number(cfg.threshold).toFixed(1);
    }
});
socket.on('data', (data) => updateVisuals(data));
