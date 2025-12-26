class SignalAnalyzer {
    constructor(windowSize = 25, threshold = 2.0) {
        this.windowSize = windowSize;
        this.threshold = threshold;
        this.samples = [];

        // EWMA (Exponentially Weighted Moving Average) factors for smoothing
        this.avgMotionIntensity = 0;
        this.alpha = 0.2; // Smoothing factor
    }

    addSample(rssi) {
        // Basic outlier filter: if RSSI is 0 or -128 (errors), ignore
        if (rssi >= 0 || rssi < -100) return;

        this.samples.push(rssi);
        if (this.samples.length > this.windowSize) {
            this.samples.shift();
        }
    }

    getStats() {
        if (this.samples.length < 5) {
            return {
                motionIntensity: 0,
                features: { stdDev: 0, peakToPeak: 0, entropy: 0 },
                motion: false,
                current: this.samples[this.samples.length - 1] || 0
            };
        }

        // --- Feature Extraction ---

        // 1. Statistical: Mean & Standard Deviation
        const sum = this.samples.reduce((a, b) => a + b, 0);
        const mean = sum / this.samples.length;
        const variance = this.samples.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / this.samples.length;
        const stdDev = Math.sqrt(variance);

        // 2. Time-Domain: Peak-to-Peak Amplitude (Dynamic Range)
        const max = Math.max(...this.samples);
        const min = Math.min(...this.samples);
        const peakToPeak = max - min;

        // 3. Time-Domain: Zero-Crossing Rate (of the centered signal)
        // High ZCR with high amplitude indicates rapid fluctuations (scintillation)
        let zeroCrossings = 0;
        for (let i = 1; i < this.samples.length; i++) {
            const prev = this.samples[i - 1] - mean;
            const curr = this.samples[i] - mean;
            if ((prev >= 0 && curr < 0) || (prev < 0 && curr >= 0)) {
                zeroCrossings++;
            }
        }
        const zcr = zeroCrossings / this.samples.length;

        // --- Sensor Fusion ---

        // We calculate a raw "Motion Intensity Index" (MII) by fusing features.
        // Heuristic Weights:
        // - StdDev is the primary indicator of volatility.
        // - PeakToPeak confirms the magnitude of the disturbance.
        // - ZCR indicates if it's high-frequency noise or slow drift.

        // Normalization factors (approximate observation):
        // Normal Wi-Fi noise: StdDev ~1.0, P2P ~3-4
        // Motion: StdDev > 3.0, P2P > 8-10

        let rawIntensity = (stdDev * 1.5) + (peakToPeak * 0.5);

        // Dampen purely slow drifts (low ZCR)
        if (zcr < 0.1) rawIntensity *= 0.8;

        // Smooth the output using EWMA to reduce jitter in the UI
        this.avgMotionIntensity = (this.alpha * rawIntensity) + ((1 - this.alpha) * this.avgMotionIntensity);

        // Thresholding against the smoothed metric
        const motion = this.avgMotionIntensity > this.threshold;

        return {
            motionIntensity: parseFloat(this.avgMotionIntensity.toFixed(2)),
            features: {
                mean: mean.toFixed(1),
                stdDev: stdDev.toFixed(2),
                peakToPeak: peakToPeak,
                zcr: zcr.toFixed(2)
            },
            motion,
            current: this.samples[this.samples.length - 1],
            // Debug data
            raw: rawIntensity.toFixed(2)
        };
    }

    setWindowSize(size) {
        this.windowSize = size;
        while (this.samples.length > size) this.samples.shift();
    }

    setThreshold(t) {
        this.threshold = t;
    }
}

module.exports = SignalAnalyzer;
