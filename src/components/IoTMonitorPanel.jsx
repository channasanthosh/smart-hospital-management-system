import React, { useEffect, useState } from "react";
import { Line } from "react-chartjs-2";
import { apiRequest } from "../api";
import { useApp } from "../context/AppContext";

export default function IoTMonitorPanel() {
  const { showToast } = useApp();
  const [iotPatient, setIotPatient] = useState({ id: "pat-1", name: "Mark Harrison" });
  const [iotLatest, setIotLatest] = useState(null);
  const [iotHistory, setIotHistory] = useState([]);
  const [iotAlertLog, setIotAlertLog] = useState([]);
  const [thresholds, setThresholds] = useState({ heart_rate_max: 110, spo2_min: 92, temp_max: 38.0 });

  useEffect(() => {
    const poll = () => {
      apiRequest(
        `/api/ops/iot/reading?patient_id=${encodeURIComponent(iotPatient.id)}&patient_name=${encodeURIComponent(iotPatient.name)}`
      )
        .then((r) => {
          setIotLatest(r);
          setIotHistory((prev) => [...prev.slice(-14), r]);
          if (r.alerts?.length) {
            setIotAlertLog((prev) => [
              { time: r.timestamp.slice(11, 19), patient: r.patient_name, alerts: r.alerts },
              ...prev.slice(0, 7),
            ]);
          }
        })
        .catch(() => {});
    };
    poll();
    const id = setInterval(poll, 3000);
    return () => clearInterval(id);
  }, [iotPatient]);

  const triggerIotScenario = async (sc) => {
    try {
      const r = await apiRequest(
        `/api/ops/iot/scenario?scenario=${sc}&patient_id=${encodeURIComponent(iotPatient.id)}&patient_name=${encodeURIComponent(iotPatient.name)}`,
        { method: "POST" }
      );
      setIotLatest(r);
      setIotHistory((prev) => [...prev.slice(-14), r]);
      if (r.alerts?.length) {
        setIotAlertLog((prev) => [
          { time: r.timestamp.slice(11, 19), patient: r.patient_name, alerts: r.alerts },
          ...prev.slice(0, 7),
        ]);
      }
      showToast(`IoT scenario triggered: ${sc}`);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const applyThresholds = async (e) => {
    e.preventDefault();
    try {
      const r = await apiRequest(
        `/api/ops/iot/thresholds?heart_rate_max=${thresholds.heart_rate_max}&spo2_min=${thresholds.spo2_min}&temp_max=${thresholds.temp_max}`,
        { method: "POST" }
      );
      setIotLatest(r);
      showToast("Alert thresholds updated.");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const iotChartData = {
    labels: iotHistory.map((h) => h.timestamp.slice(11, 19)),
    datasets: [
      { label: "Heart Rate (bpm)", data: iotHistory.map((h) => h.heart_rate_bpm), borderColor: "#dc2626", tension: 0.3 },
      { label: "SpO2 (%)", data: iotHistory.map((h) => h.spo2_percent), borderColor: "#2563eb", tension: 0.3 },
    ],
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <div>
            <h3>IoT Patient Vitals Monitoring Simulator</h3>
            <span className="badge badge-sim">SIMULATED BIOMETRIC TELEMETRY — DEMO DATA ONLY</span>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <select
              className="form-control"
              style={{ width: "auto" }}
              value={iotPatient.id}
              onChange={(e) => {
                const id = e.target.value;
                setIotPatient(id === "pat-1" ? { id: "pat-1", name: "Mark Harrison" } : { id: "pat-2", name: "Jane Smith" });
              }}
            >
              <option value="pat-1">Patient: Mark Harrison</option>
              <option value="pat-2">Patient: Jane Smith</option>
            </select>
            {["normal", "tachycardia", "hypoxia", "fever"].map((sc) => (
              <button
                key={sc}
                className={`btn btn-sm ${iotLatest?.scenario === sc ? "btn-danger" : "btn-outline"}`}
                onClick={() => triggerIotScenario(sc)}
              >
                {sc}
              </button>
            ))}
          </div>
        </div>

        {iotLatest && (
          <div className="grid-4" style={{ marginBottom: 16 }}>
            <div className="card">
              <div>Heart Rate</div>
              <h2 style={{ color: iotLatest.heart_rate_bpm > thresholds.heart_rate_max ? "var(--color-danger)" : undefined }}>
                {iotLatest.heart_rate_bpm} bpm
              </h2>
            </div>
            <div className="card">
              <div>SpO₂</div>
              <h2 style={{ color: iotLatest.spo2_percent < thresholds.spo2_min ? "var(--color-danger)" : undefined }}>
                {iotLatest.spo2_percent}%
              </h2>
            </div>
            <div className="card">
              <div>Temperature</div>
              <h2 style={{ color: iotLatest.temperature_c > thresholds.temp_max ? "var(--color-danger)" : undefined }}>
                {iotLatest.temperature_c} °C
              </h2>
            </div>
            <div className="card">
              <div>Resp. Rate</div>
              <h2>{iotLatest.respiratory_rate} /min</h2>
            </div>
          </div>
        )}

        {iotLatest?.alerts?.length > 0 && (
          <div style={{ padding: 12, borderRadius: 10, background: "var(--color-danger-soft)", color: "var(--color-danger)", marginBottom: 14 }}>
            {iotLatest.alerts.map((al, i) => (
              <div key={i}><strong><i className="fas fa-bell" /> {al}</strong></div>
            ))}
          </div>
        )}

        <Line data={iotChartData} />
      </div>

      <div className="grid-2">
        <div className="card">
          <h4 style={{ marginBottom: 10 }}>Configurable Demo Alert Thresholds</h4>
          <form onSubmit={applyThresholds} className="grid-3">
            <div>
              <label className="form-label">Max HR (bpm)</label>
              <input type="number" className="form-control" value={thresholds.heart_rate_max} onChange={(e) => setThresholds({ ...thresholds, heart_rate_max: Number(e.target.value) })} />
            </div>
            <div>
              <label className="form-label">Min SpO₂ (%)</label>
              <input type="number" className="form-control" value={thresholds.spo2_min} onChange={(e) => setThresholds({ ...thresholds, spo2_min: Number(e.target.value) })} />
            </div>
            <div>
              <label className="form-label">Max Temp (°C)</label>
              <input type="number" step="0.1" className="form-control" value={thresholds.temp_max} onChange={(e) => setThresholds({ ...thresholds, temp_max: Number(e.target.value) })} />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" style={{ gridColumn: "1 / -1" }}>Update Alert Thresholds</button>
          </form>
        </div>
        <div className="card">
          <h4 style={{ marginBottom: 10 }}>Triggered Abnormal Alert Log</h4>
          {iotAlertLog.length === 0 ? (
            <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
              All simulated vitals within thresholds. Click tachycardia, hypoxia, or fever above to test abnormal alert generation.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {iotAlertLog.map((entry, idx) => (
                <div key={idx} style={{ fontSize: "0.82rem", padding: 8, borderRadius: 8, background: "var(--color-danger-soft)", color: "var(--color-danger)" }}>
                  <strong>{entry.time} ({entry.patient}):</strong> {entry.alerts.join(" | ")}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
