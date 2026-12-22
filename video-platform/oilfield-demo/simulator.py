"""Send oilfield telemetry through the existing ThingsBoard Gateway device."""

import json
import math
import os
import random
import signal
import sys
import threading
import time
from pathlib import Path

CATALOG = json.loads(Path(__file__).with_name("catalog.json").read_text(encoding="utf-8"))
RUNTIME = Path("/run/oilfield")
CREDENTIAL = RUNTIME / "gateway"
HEARTBEAT = RUNTIME / "last-report"
INTERVAL_SECONDS = 2


def telemetry(frame, rng):
    """Keep field 01's ranges and keys. Fields 02/03 use distinct smooth trends."""
    timestamp = time.time_ns() // 1_000_000
    payload = {}
    for offset, device in enumerate(CATALOG["devices"]):
        key = device["telemetryKey"]
        limits = device["limits"]
        if limits is None:
            value = True
        else:
            low, high = limits
            if device["field"] == 1:
                value = rng.uniform(low, high)
            else:
                # Keep new demo wells inside normal operating bands.
                high = min(high, 89) if key == "waterCut" else high
                ratio = (0.62 if device["field"] == 2 else 0.37) + 0.17 * math.sin(frame / 18 + offset / 5)
                value = low + (high - low) * ratio
            decimals = device["decimals"]
            value = round(value, decimals) if decimals else round(value)
        values = {key: value}
        if key == "cctv" and device["field"] != 1:
            values["online"] = True
        payload[device["name"]] = [{"ts": timestamp, "values": values}]
    return payload


def simulate(stopping):
    from paho.mqtt import client as mqtt

    while not CREDENTIAL.is_file():
        if stopping.wait(1):
            return
    username = CREDENTIAL.read_text(encoding="utf-8").strip()
    if not username:
        raise RuntimeError("Gateway credential is empty")

    connected = threading.Event()
    connection_generation = 0
    rejected = set()
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=CATALOG["gateway"], protocol=mqtt.MQTTv5)
    client.username_pw_set(username)
    del username

    def on_connect(_client, _userdata, _flags, reason, _properties):
        nonlocal connection_generation
        if reason.is_failure:
            print(f"ThingsBoard rejected the connection ({reason})")
            return
        connection_generation += 1
        connected.set()

    def on_disconnect(_client, _userdata, _flags, reason, _properties):
        connected.clear()
        HEARTBEAT.unlink(missing_ok=True)
        if str(reason) == "Session taken over":
            print("The legacy Gateway connection took over. Stop it and use the demo start button again.")
            stopping.set()

    def on_publish(_client, _userdata, mid, reason, _properties):
        if reason.is_failure:
            rejected.add(mid)

    def publish(topic, payload):
        message = client.publish(topic, json.dumps(payload, separators=(",", ":")), qos=1)
        message.wait_for_publish(timeout=5)
        if not message.is_published():
            raise RuntimeError("Publish acknowledgment timed out")
        if message.mid in rejected:
            rejected.discard(message.mid)
            raise RuntimeError("ThingsBoard rejected a Gateway message")

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_publish = on_publish
    client.reconnect_delay_set(2, 15)
    client.connect_async(os.environ["OILFIELD_TB_MQTT_HOST"], int(os.environ["OILFIELD_TB_MQTT_PORT"]), 30)
    client.loop_start()
    generation = 0
    frame = 0
    rng = random.Random()
    try:
        while not stopping.is_set():
            if not connected.wait(1):
                continue
            try:
                if generation != connection_generation:
                    current_generation = connection_generation
                    for device in CATALOG["devices"]:
                        publish("v1/gateway/connect", {"device": device["name"], "type": device["profile"]})
                    attributes = {
                        device["name"]: {
                            "supportsLive": True,
                            "supportsPlayback": False,
                            "supportsPtz": False,
                            "supportsZoom": False,
                            "supportsPreset": False,
                            "supportsAudio": False,
                        }
                        for device in CATALOG["devices"] if device["telemetryKey"] == "cctv" and device["field"] != 1
                    }
                    publish("v1/gateway/attributes", attributes)
                    generation = current_generation
                publish("v1/gateway/telemetry", telemetry(frame, rng))
                HEARTBEAT.touch()
                if frame == 0:
                    print(f"ThingsBoard acknowledged telemetry for {len(CATALOG['devices'])} devices")
                frame += 1
            except (RuntimeError, ValueError):
                HEARTBEAT.unlink(missing_ok=True)
                print("ThingsBoard has not acknowledged the Gateway messages")
            stopping.wait(INTERVAL_SECONDS)
    finally:
        client.disconnect()
        client.loop_stop()
        HEARTBEAT.unlink(missing_ok=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["--health"]:
        try:
            sys.exit(0 if time.time() - HEARTBEAT.stat().st_mtime < 15 else 1)
        except FileNotFoundError:
            sys.exit(1)
    stop = threading.Event()
    for event in (signal.SIGTERM, signal.SIGINT):
        signal.signal(event, lambda *_: stop.set())
    simulate(stop)
