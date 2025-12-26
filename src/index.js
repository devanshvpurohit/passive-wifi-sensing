const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const FastScanner = require('./lib/scanner');
const SignalAnalyzer = require('./lib/analyzer');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Config
const CONFIG = {
    port: 3000,
    threshold: 4.0 // Default CFAR threshold
};

// Init Modules
const scanner = new FastScanner();
const analyzer = new SignalAnalyzer(50); // 50 samples @ 10Hz = 5 seconds window

app.use(express.static('public'));

// Real-time Data Handling
scanner.on('data', (data) => {
    // 1. Process Data
    const status = analyzer.addSample(data.rssi);

    // 2. Broadcast if calibrating
    if (status && status.calibrating) {
        io.emit('data', {
            calibrating: true,
            progress: status.progress,
            current: data.rssi
        });
        return;
    }

    // 3. Analyze
    const stats = analyzer.getStats(CONFIG.threshold);
    stats.source = data.source;

    // 4. Update Clients
    io.emit('data', stats);
});

// Socket Handling
io.on('connection', (socket) => {
    console.log('Client connected');
    socket.emit('config', { threshold: CONFIG.threshold });

    socket.on('updateConfig', (newConfig) => {
        if (newConfig.threshold) {
            CONFIG.threshold = parseFloat(newConfig.threshold);
            console.log(`Threshold set to ${CONFIG.threshold}`);
            io.emit('config', { threshold: CONFIG.threshold });
        }
    });

    socket.on('recalibrate', () => {
        console.log('Recalibrating...');
        analyzer.recalibrate();
    });
});

// Start
scanner.start();
server.listen(CONFIG.port, () => {
    console.log(`\n=== SENTINEL v3.0 (High Precision) ===`);
    console.log(`Engine: CoreWLAN via Python Bridge`);
    console.log(`Sampling Rate: ~10 Hz`);
    console.log(`UI: http://localhost:${CONFIG.port}\n`);
});

process.on('SIGINT', () => {
    scanner.stop();
    process.exit();
});
