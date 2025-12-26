const { exec } = require('child_process');
const fs = require('fs');

// Potential paths for the airport utility
const AIRPORT_PATHS = [
    '/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport',
    '/System/Library/PrivateFrameworks/Apple80211.framework/Resources/airport',
    '/System/Library/PrivateFrameworks/Apple80211.framework/Versions/A/Resources/airport'
];

let cachedMethod = null;
let cachedPath = null;

function getWifiInfo() {
    return new Promise((resolve, reject) => {
        // Strategy 1: airport utility (fastest)
        if (cachedMethod === 'airport' || !cachedMethod) {
            let airportPath = cachedPath;
            if (!airportPath) {
                for (const p of AIRPORT_PATHS) {
                    if (fs.existsSync(p)) {
                        airportPath = p;
                        cachedPath = p;
                        cachedMethod = 'airport';
                        break;
                    }
                }
            }

            if (airportPath) {
                exec(`${airportPath} -I`, (err, stdout) => {
                    if (err) {
                        // If airport fails, fall back to next method
                        cachedMethod = null; // reset
                        return resolve(getWifiInfoBySystemProfiler());
                    }
                    const lines = stdout.split('\n');
                    let rssi = null;
                    let noise = null;

                    for (const line of lines) {
                        const trimmed = line.trim();
                        if (trimmed.startsWith('agrCtlRSSI:')) {
                            rssi = parseInt(trimmed.split(':')[1].trim(), 10);
                        } else if (trimmed.startsWith('agrCtlNoise:')) {
                            noise = parseInt(trimmed.split(':')[1].trim(), 10);
                        }
                    }

                    if (rssi !== null) {
                        resolve({ rssi, noise, source: 'airport' });
                    } else {
                        // Parse error, fallback
                        cachedMethod = null;
                        resolve(getWifiInfoBySystemProfiler());
                    }
                });
                return;
            }
        }

        // Strategy 2: system_profiler (slower, but reliable on standard macOS if airport is missing)
        // Note: This takes 1-2 seconds to run.
        if (cachedMethod === 'profiler' || !cachedMethod) {
            getWifiInfoBySystemProfiler().then(resolve).catch(reject);
            return;
        }

        // If we reach here, we haven't found a method or both failed.
        // Try profiler one last time if we haven't.
        getWifiInfoBySystemProfiler().then(resolve).catch(reject);
    });
}

function getWifiInfoBySystemProfiler() {
    return new Promise((resolve, reject) => {
        cachedMethod = 'profiler';
        // We grep for minimal output to speed up if possible, but system_profiler is voluminous
        exec('system_profiler SPAirPortDataType', (err, stdout) => {
            if (err) return reject(err);

            // Output format:
            // Current Network Information:
            //    SSID:
            //       PHY Mode: ...
            //       Signal / Noise: -58 dBm / -92 dBm

            const lines = stdout.split('\n');
            let rssi = null;
            let noise = null;

            for (const line of lines) {
                if (line.includes('Signal / Noise:')) {
                    // Example: "          Signal / Noise: -58 dBm / -92 dBm"
                    const parts = line.split(':')[1].trim().split('/');
                    if (parts.length >= 1) {
                        const signalPart = parts[0].replace('dBm', '').trim();
                        rssi = parseInt(signalPart, 10);
                    }
                    if (parts.length >= 2) {
                        const noisePart = parts[1].replace('dBm', '').trim();
                        noise = parseInt(noisePart, 10);
                    }
                    // Usually the first one is the connected network
                    break;
                }
            }

            if (rssi !== null) {
                resolve({ rssi, noise, source: 'system_profiler' });
            } else {
                reject(new Error('Could not parse RSSI from system_profiler'));
            }
        });
    });
}

module.exports = { getWifiInfo };
