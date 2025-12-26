const { spawn } = require('child_process');
const EventEmitter = require('events');
const path = require('path');

class FastScanner extends EventEmitter {
    constructor() {
        super();
        this.process = null;
        this.pythonScript = path.join(__dirname, 'wifi-poller.py');
    }

    start() {
        this.process = spawn('python3', ['-u', this.pythonScript]);

        this.process.stdout.on('data', (data) => {
            // Data might come in chunks containing multiple lines
            const lines = data.toString().split('\n');
            lines.forEach(line => {
                if (!line.trim()) return;
                try {
                    const json = JSON.parse(line);
                    this.emit('data', {
                        rssi: json.rssi,
                        ts: json.ts,
                        source: 'CoreWLAN (Python)'
                    });
                } catch (e) {
                    // Ignore parse errors from partial lines
                }
            });
        });

        this.process.stderr.on('data', (data) => {
            console.error(`[Scanner Error] ${data}`);
        });

        this.process.on('close', (code) => {
            console.log(`Scanner exited with code ${code}`);
            // Auto restart if it crashes
            setTimeout(() => this.start(), 1000);
        });
    }

    stop() {
        if (this.process) {
            this.process.kill();
            this.process = null;
        }
    }
}

// Export a singleton or class
module.exports = FastScanner;
