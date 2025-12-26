# Passive Wi-Fi Motion Sensing System (SENTINEL v2.0)

## Project Overview
This project is a **Passive Wi-Fi Sensing System** designed to detect human motion and presence using the existing Wi-Fi hardware on a macOS device. It does **not** requires specialized radar hardware or custom drivers. Instead, it analyzes the inevitable fluctuations in the **Received Signal Strength Indicator (RSSI)** caused by the multipath propagation effects of human bodies moving through the RF field.

## Core Concept: "Wi-Fi is a sensor"
Radio Frequency (RF) signals bounce off objects in a room (Multipath Propagation). A static room produces a relatively stable signal. When a human (a large bag of water) moves, they disturb these paths, causing constructive and destructive interference at the receiver. This manifests as increased variance and volatility in the RSSI metric.

**Scientific Approach:**
> "The system extracts time-domain and statistical features from RSSI signals and fuses them into a motion intensity metric for real-time passive RF sensing."

## Technical Architecture

### 1. Sensing Layer (Backend)
- **Environment**: Node.js on macOS (Apple Silicon).
- **Data Source**: Uses native system tools (`system_profiler` / `airport` utility) to poll Wi-Fi link metrics at ~2-5Hz.
- **Signal Processing Pipeline**:
    1.  **Ingestion**: Raw RSSI (dBm) samples are collected into a sliding window (N=20).
    2.  **Feature Extraction**:
        -   **Standard Deviation ($\sigma$)**: Measures volatility/variance.
        -   **Peak-to-Peak Amplitude**: Measures the dynamic range of the disturbance.
        -   **Zero-Crossing Rate (ZCR)**: Distinguishes high-frequency human motion from slow environmental drift.
    3.  **Sensor Fusion**: 
        -   Features are combined into a weighted **Motion Intensity Index (MII)**.
        -   Formula approximation: $MII = (\alpha \cdot \sigma) + (\beta \cdot P2P)$.
        -   **EWMA Smoothing**: The result is smoothed to prevent jittery UI.

### 2. Communication Layer
- **Protocol**: WebSockets (`socket.io`).
- **Data Flow**: The backend pushes the calculated MII object (`{ motionIntensity, features, motion: bool }`) to the frontend in real-time.
- **Bi-directional**: The frontend can send calibration commands (threshold adjustments) back to the server.

### 3. Visualization Layer (Frontend)
- **Framework**: Vanilla HTML, CSS (Cyberpunk/Military aesthetic), Javascript.
- **Visuals**:
    -   **Radar Interface**: CSS-based radial scanner with dynamic emitter pulses.
    -   **Real-time Charts**: `Chart.js` for time-series analysis of the MII.
    -   **Temporal Heatmap**: Custom Canvas rendering of intensity history (Blue/Safe -> Red/Threat).
    -   **Alert System**: Full-screen "Anomaly Detected" overlays triggered by the MII threshold.

## Key Features
1.  **Hardware Agnostic Client**: The UI is web-based, allowing any device (Phone/Tablet) on the local network to act as the "Monitor," while the Mac acts as the "Sensor."
2.  **Adaptive Calibration**: Users can adjust the sensitivity threshold dynamically via a slider to account for different RF environments (e.g., a noisy office vs. a quiet home).
3.  **Privacy-First**: The system operates entirely at the physical link layer (RSSI) and does not inspect packet contents or traffic data.

## Limitations
-   **Granularity**: RSSI is a coarse metric (integer dBm values). It lacks the precision of Channel State Information (CSI) used in academic research, making it hard to detect subtle breathing or stationary presence.
-   **Sampling Rate**: Restricted by macOS OS-level polling limits (approx 1-2 samples/sec via `system_profiler`).
-   **Interference**: Can be triggered by other RF devices or sudden network load changes (though the ZCR filter helps mitigate this).
