from __future__ import annotations

import random
from datetime import datetime, timezone
from typing import Any


class IoTSimulatorState:
    def __init__(self) -> None:
        self.scenario: str = "normal"  # normal | tachycardia | hypoxia | fever
        self.thresholds = {
            "heart_rate_max": 110,
            "heart_rate_min": 50,
            "spo2_min": 92,
            "temp_max": 38.0,
        }

    def generate_reading(self, patient_id: str = "pat-1", patient_name: str = "Mark Harrison") -> dict[str, Any]:
        if self.scenario == "tachycardia":
            hr = random.randint(118, 138)
            spo2 = random.randint(95, 98)
            temp = round(random.uniform(36.7, 37.3), 1)
        elif self.scenario == "hypoxia":
            hr = random.randint(92, 108)
            spo2 = random.randint(85, 90)
            temp = round(random.uniform(36.6, 37.2), 1)
        elif self.scenario == "fever":
            hr = random.randint(96, 114)
            spo2 = random.randint(94, 98)
            temp = round(random.uniform(38.3, 39.4), 1)
        else:
            hr = random.randint(68, 86)
            spo2 = random.randint(96, 99)
            temp = round(random.uniform(36.4, 37.0), 1)

        alerts: list[str] = []
        if hr > self.thresholds["heart_rate_max"]:
            alerts.append(f"SIMULATED ALERT: High Heart Rate ({hr} bpm > {self.thresholds['heart_rate_max']})")
        if hr < self.thresholds["heart_rate_min"]:
            alerts.append(f"SIMULATED ALERT: Low Heart Rate ({hr} bpm < {self.thresholds['heart_rate_min']})")
        if spo2 < self.thresholds["spo2_min"]:
            alerts.append(f"SIMULATED ALERT: Low SpO2 ({spo2}% < {self.thresholds['spo2_min']}%)")
        if temp > self.thresholds["temp_max"]:
            alerts.append(f"SIMULATED ALERT: Elevated Temp ({temp}°C > {self.thresholds['temp_max']}°C)")

        return {
            "is_simulated": True,
            "label": "SIMULATED IOT DEMO DATA (NOT LIVE HARDWARE)",
            "patient_id": patient_id,
            "patient_name": patient_name,
            "scenario": self.scenario,
            "heart_rate_bpm": hr,
            "spo2_percent": spo2,
            "temperature_c": temp,
            "respiratory_rate": random.randint(14, 20) if self.scenario == "normal" else random.randint(22, 28),
            "alerts": alerts,
            "thresholds": self.thresholds,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }


iot_simulator = IoTSimulatorState()
