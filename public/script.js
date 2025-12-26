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
    calibOverlay: document.getElementById('calib-overlay'),
    calibFill: document.getElementById('calib-fill'),

    emitter: document.getElementById('core-emitter'),
    radar: document.querySelector('.radar-ui'),
    blipsContainer: document.getElementById('radar-blips'),

    // Controls
    threshInput: document.getElementById('thresholdEnv'),
    threshDisplay: document.getElementById('thresholdDisplay'),
    btnCalib: document.getElementById('btn-recalibrate'),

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
            tension: 0.2, // Tighter tension for high precision data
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
                suggestedMax: 10, // Higher range for MII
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

els.btnCalib.addEventListener('click', () => {
    socket.emit('recalibrate');
});

function drawHeatmap() {
    const w = els.heatmap.canvas.width;
    const h = els.heatmap.canvas.height;
    const ctx = els.heatmap;
    ctx.clearRect(0, 0, w, h);

    const barW = w / MAX_HEATMAP;

    heatmapHistory.forEach((val, i) => {
        let r, g, b;
        // CFAR MII values: 0-2 (Noise), 2-5 (Motion), 5+ (Strong)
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
    if (intensity < 2.0) return; // Higher floor for noise rejection

    const count = Math.min(5, Math.floor(intensity / 2));

    for (let i = 0; i < count; i++) {
        const blip = document.createElement('div');
        blip.classList.add('blip');

        if (intensity > 8.0) blip.classList.add('strong');
        else if (intensity < 4.0) blip.classList.add('weak');

        const angle = Math.random() * 2 * Math.PI;
        const r = Math.random() * 42;

        const x = 50 + (r * Math.cos(angle));
        const y = 50 + (r * Math.sin(angle));

        blip.style.left = `${x}%`;
        blip.style.top = `${y}%`;

        els.blipsContainer.appendChild(blip);
        setTimeout(() => blip.remove(), 800);
    }
}


function updateVisuals(data) {
    // Calibration Mode
    if (data.calibrating) {
        els.calibOverlay.classList.add('active');
        els.calibFill.style.width = `${data.progress * 100}%`;
        els.rssiVal.innerText = data.current;
        return;
    } else {
        els.calibOverlay.classList.remove('active');
    }

    // Normal Mode
    els.rssiVal.innerText = data.current;

    if (data.features) {
        els.stdVal.innerText = data.features.stdDev;
        els.ppVal.innerText = data.features.peakToPeak;
    }

    els.miiVal.innerText = data.motionIntensity.toFixed(2);
    els.intensityTag.innerText = `INTENSITY: ${data.motionIntensity.toFixed(1)}`;

    spawnBlip(data.motionIntensity);

    if (data.motion) {
        if (!isMotionActive) {
            isMotionActive = true;
            els.alertOverlay.classList.add('active');
            els.motionStatus.innerText = "THREAT DETECTED";
            els.motionStatus.classList.remove('safe');
            els.motionStatus.classList.add('danger');

            els.emitter.style.backgroundColor = '#FF2A2A';
            els.emitter.style.boxShadow = '0 0 60px #FF2A2A';
            els.emitter.style.transform = 'translate(-50%, -50%) scale(2.0)';
        }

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
        }, 800);
    }

    // Update Graphs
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
