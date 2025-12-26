class SignalAnalyzer {
    constructor(windowSize = 50, cf_guard = 10, cf_train = 40) {
        this.windowSize = windowSize;
        this.samples = []; // RAW RSSI samples

        // CFAR (Constant False Alarm Rate) Parameters
        this.calibrationMode = true;
        this.calibrationBuffer = [];
        this.noiseMean = -60; // Initial guess
        this.noiseStd = 1.0;

        // EWMA Smoothing for result
        this.avgIntensity = 0;
        this.alpha = 0.15; // Faster reaction time for 10Hz data
    }

    addSample(rssi) {
        if (rssi >= 0 || rssi < -100) return;

        // Calibration Phase (First 5 seconds / 50 samples)
        if (this.calibrationMode) {
            this.calibrationBuffer.push(rssi);
            if (this.calibrationBuffer.length > 50) {
                this.finishCalibration();
            }
            return { calibrating: true, progress: this.calibrationBuffer.length / 50 };
        }

        // Add to main window
        this.samples.push(rssi);
        if (this.samples.length > this.windowSize) this.samples.shift();
    }

    finishCalibration() {
        const sum = this.calibrationBuffer.reduce((a, b) => a + b, 0);
        this.noiseMean = sum / this.calibrationBuffer.length;
        const variance = this.calibrationBuffer.reduce((a, b) => a + Math.pow(b - this.noiseMean, 2), 0) / this.calibrationBuffer.length;
        this.noiseStd = Math.sqrt(variance);

        // Sanity check
        if (this.noiseStd < 0.5) this.noiseStd = 0.5; // Floor noise

        console.log(`[Calibrated] Mean: ${this.noiseMean.toFixed(2)}, StdDev: ${this.noiseStd.toFixed(2)}`);
        this.calibrationMode = false;
    }

    getStats(thresholdFactor = 4.0) {
        if (this.calibrationMode || this.samples.length < 10) {
            return {
                motionIntensity: 0,
                features: { stdDev: 0, peakToPeak: 0 },
                motion: false,
                current: this.samples[this.samples.length - 1] || 0,
                calibrating: true
            };
        }

        // 1. Calculate Local Statistics (Current Window)
        const sum = this.samples.reduce((a, b) => a + b, 0);
        const localMean = sum / this.samples.length;
        // const localVar = this.samples.reduce((a, b) => a + Math.pow(b - localMean, 2), 0) / this.samples.length;
        // const localStd = Math.sqrt(localVar);

        // 2. CFAR - Adaptive Thresholding
        // Instead of raw variance, we look at Deviation from Calibrated Noise Profile

        // Metric A: Absolute Deviation from Mean (how far are we from silence?)
        // We use recent samples to see if they are outliers compared to noise profile
        let outlierScore = 0;
        const recentSamples = this.samples.slice(-5); // Look at last 0.5s

        recentSamples.forEach(s => {
            const zScore = Math.abs(s - this.noiseMean) / this.noiseStd;
            if (zScore > 3) outlierScore += (zScore - 3); // Accumulate magnitude of outliers
        });

        // Metric B: Peak-to-Peak (Dynamic Range)
        const max = Math.max(...this.samples);
        const min = Math.min(...this.samples);
        const p2p = max - min;

        // 3. Fusion
        // If p2p is high AND we have outliers relative to noise -> MOTION
        let rawIntensity = (outlierScore * 1.5) + (p2p * 0.5);

        // Smooth
        this.avgIntensity = (this.alpha * rawIntensity) + ((1 - this.alpha) * this.avgIntensity);

        // Adaptive Threshold:
        // We expect rawIntensity to be close to 0 in silence.
        // False Alarm rejection: threshold is user configurable multiplier of noise floor?
        // Actually, let user set 'Sensitivity' which scales the rawIntensity output.

        const motion = this.avgIntensity > thresholdFactor;

        return {
            motionIntensity: parseFloat(this.avgIntensity.toFixed(2)),
            features: {
                stdDev: this.noiseStd.toFixed(2), // Send noise profile std
                peakToPeak: p2p,
            },
            motion,
            current: this.samples[this.samples.length - 1],
            calibrating: false
        };
    }

    recalibrate() {
        this.calibrationMode = true;
        this.calibrationBuffer = [];
        this.samples = []; // Reset history
    }

    setThreshold(t) {
        // Handled in main loop
    }
}

module.exports = SignalAnalyzer;
