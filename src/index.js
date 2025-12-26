const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { getWifiInfo } = require('./lib/scanner');
const SignalAnalyzer = require('./lib/analyzer');
const open = require('open'); // Optional, to open browser automatically

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Configuration
const CONFIG = {
    sampleInterval: 500,
    windowSize: 20,
    threshold: 1.5,
    port: 3000
};

const analyzer = new SignalAnalyzer(CONFIG.windowSize, CONFIG.threshold);

// Serve static files
app.use(express.static('public'));

// Socket.io for real-time updates
io.on('connection', (socket) => {
    console.log('Web client connected');

    // Send initial config
    socket.emit('config', {
        threshold: CONFIG.threshold,
        windowSize: CONFIG.windowSize
    });

    // Allow client to update threshold
    socket.on('updateConfig', (newConfig) => {
        if (newConfig.threshold) {
            CONFIG.threshold = parseFloat(newConfig.threshold);
            analyzer.setThreshold(CONFIG.threshold);
            console.log(`Threshold updated to ${CONFIG.threshold}`);
            // Broadcast new config to all clients
            io.emit('config', { threshold: CONFIG.threshold });
        }
    });

    socket.on('disconnect', () => {
        console.log('Web client disconnected');
    });
});

// Store history for "heatmap" (last 1000 data points)
const history = [];
const MAX_HISTORY = 1000;

async function loop() {
    try {
        const start = Date.now();
        const data = await getWifiInfo();

        analyzer.addSample(data.rssi);
        const stats = analyzer.getStats();

        // Add timestamp to stats
        stats.timestamp = Date.now();
        stats.source = data.source;

        // Maintain history
        history.push({
            t: stats.timestamp,
            v: stats.variance,
            m: stats.motion
        });
        if (history.length > MAX_HISTORY) history.shift();

        // Broadcast to web clients
        io.emit('data', stats);

        const duration = Date.now() - start;
        const delay = Math.max(100, CONFIG.sampleInterval - duration);

        setTimeout(loop, delay);
    } catch (err) {
        console.error("Scanner Error:", err.message);
        setTimeout(loop, 2000);
    }
}

// Start Server
server.listen(CONFIG.port, () => {
    console.log(`\n=== Wi-Fi Radar Server Running ===`);
    console.log(`Access the UI at: http://localhost:${CONFIG.port}`);
    console.log(`Press Ctrl+C to stop.`);

    // Attempt to open browser? No, let user do it to avoid annoyance during dev
    // but we can print it nicely.
});

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\nStopping server...'); // Clean exit
    process.exit();
});

// Start loop
loop();
