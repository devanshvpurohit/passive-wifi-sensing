# Passive Wi-Fi Sensing on macOS

This application uses the fluctuations in Wi-Fi signal strength (RSSI) to passively detect human presence or motion near the computer. It runs on Node.js and relies on native macOS system tools.

## How It Works
Wi-Fi signals are affected by physical objects, including human bodies. As you move around, you reflect and absorb radio waves, causing the Received Signal Strength Indicator (RSSI) at your computer to fluctuate. This app monitors these fluctuations (variance/standard deviation) over a rolling time window. When the variance exceeds a set threshold, "Motion Detected" is triggered.

## Prerequisites
- **macOS** (Apple Silicon or Intel)
- **Node.js** (v14 or higher)
- **Wi-Fi** must be connected to an access point.

## Installation
1. Navigate to the directory:
   ```bash
   cd passive-wifi-sensing
   ```
2. Install dependencies:
   ```bash
   npm install
   ```

## Usage
Run the application:
```bash
npm start
```

### Controls
- **Up Arrow**: Increase detection threshold (make it less sensitive)
- **Down Arrow**: Decrease detection threshold (make it more sensitive)
- **Ctrl+C**: Quit

## Technical Details
- **Data Source**: Uses the `airport` utility (deprecated but often present) or falls back to `system_profiler` to fetch RSSI.
- **Analysis**: Calculates the Standard Deviation of the RSSI over a sliding window (default 20 samples).
- **Privacy**: This tool is **passive**. It does not transmit packets or monitor network traffic content. It only reads the physical link quality metrics of your own connection.

## Troubleshooting
- **Slow updates**: If the `airport` utility is missing on your system, the app falls back to `system_profiler`, which is significantly slower (1-2s per sample). This makes motion detection more sluggish/delayed.
- **False Positives**: Wi-Fi signals fluctuate naturally due to interference. Adjust the threshold using the arrow keys to filter out noise.
