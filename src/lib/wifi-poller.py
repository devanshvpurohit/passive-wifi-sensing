import CoreWLAN
import time
import sys
import json

def get_rssi():
    try:
        cur_interface = CoreWLAN.CWWiFiClient.sharedWiFiClient().interface()
        if not cur_interface:
            return None
        return cur_interface.rssiValue()
    except Exception as e:
        return None

def main():
    # Fast polling loop
    while True:
        rssi = get_rssi()
        if rssi is not None and rssi != 0:
            # Output JSON for easy parsing
            print(json.dumps({"rssi": rssi, "ts": time.time()}))
            sys.stdout.flush()
        
        # 10 Hz sampling rate (high precision)
        time.sleep(0.1)

if __name__ == "__main__":
    main()
