import React, { useEffect, useState } from "react";
import { Line } from "react-chartjs-2";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend } from "chart.js";
import { Link, Navigate } from "react-router-dom";
import { apiRequest } from "../api";
import { CareMindPanel } from "../components/CareMindWidget";
import { useApp } from "../context/AppContext";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

export default function PatientDashboard() {
  const { user, showToast, liveEventTick } = useApp();
  const [tab, setTab] = useState("overview");
  const [appointments, setAppointments] = useState([]);
  const [queueData, setQueueData] = useState({ queue: [], confidence: "" });
  const [dash, setDash] = useState({ medical_history: [], consent: {}, measurements: [], reminders: [], reports: [] });
  const [notifications, setNotifications] = useState([]);
  const [selectedPresc, setSelectedPresc] = useState(null);

  // Forms
  const [historyInput, setHistoryInput] = useState("");
  const [measForm, setMeasForm] = useState({ metric_type: "Heart Rate", value: "", unit: "bpm", notes: "" });
  const [remForm, setRemForm] = useState({ title: "", dosage_or_note: "", schedule_time: "09:00 AM", reminder_type: "Medication" });
  const [reportTextForm, setReportTextForm] = useState({ title: "Lab Blood Panel", raw_text: "Hemoglobin: 13.9 g/dL (Ref: 13.5 - 17.5)\nFasting Glucose: 112 mg/dL (Ref: 70 - 99)\nTotal Cholesterol: 188 mg/dL (Ref: <200)" });
  const [uploadFile, setUploadFile] = useState(null);

  const loadAll = async () => {
    try {
      const [aptRes, dashRes, qRes, notifRes] = await Promise.all([
        apiRequest("/api/appointments"),
        apiRequest("/api/patient/dashboard"),
        apiRequest("/api/ops/queue"),
        apiRequest("/api/patient/notifications"),
      ]);
      setAppointments(aptRes.appointments || []);
      setDash(dashRes);
      setQueueData(qRes);
      setNotifications(notifRes.notifications || []);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  useEffect(() => {
    if (user?.role === "patient") loadAll();
  }, [user, liveEventTick]);

  if (!user || user.role !== "patient") {
    return <Navigate to="/login/patient" replace />;
  }

  const cancelApt = async (id) => {
    if (!window.confirm("Cancel this appointment?")) return;
    try {
      await apiRequest(`/api/appointments/${id}`, { method: "PATCH", body: JSON.stringify({ status: "Cancelled" }) });
      showToast("Appointment cancelled.");
      loadAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const downloadReceipt = (apt) => {
    const txt = `SMARTCARE AI HOSPITAL\nReceipt: ${apt.id}\nPatient: ${apt.patient_name}\nDoctor: ${apt.doctor_name} (${apt.department_name})\nSchedule: ${apt.date} @ ${apt.time}\nToken: #${apt.token_number}\nStatus: ${apt.status}`;
    const blob = new Blob([txt], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Receipt_${apt.id}.txt`;
    a.click();
  };

  const addHistory = async (e) => {
    e.preventDefault();
    if (!historyInput.trim()) return;
    const res = await apiRequest("/api/patient/history", { method: "POST", body: JSON.stringify({ item: historyInput }) });
    setDash((d) => ({ ...d, medical_history: res.medical_history }));
    setHistoryInput("");
    showToast("Medical history updated.");
  };

  const removeHistory = async (idx) => {
    const res = await apiRequest(`/api/patient/history/${idx}`, { method: "DELETE" });
    setDash((d) => ({ ...d, medical_history: res.medical_history }));
  };

  const toggleConsent = async (key) => {
    const updated = { [key]: !dash.consent[key] };
    const res = await apiRequest("/api/patient/consent", { method: "PATCH", body: JSON.stringify(updated) });
    setDash((d) => ({ ...d, consent: res.consent }));
    showToast("Privacy consent preference saved.");
  };

  const addMeasurement = async (e) => {
    e.preventDefault();
    await apiRequest("/api/patient/measurements", {
      method: "POST",
      body: JSON.stringify({ ...measForm, value: Number(measForm.value), is_simulated: false }),
    });
    setMeasForm({ ...measForm, value: "", notes: "" });
    showToast("Measurement recorded.");
    loadAll();
  };

  const addReminder = async (e) => {
    e.preventDefault();
    await apiRequest("/api/patient/reminders", { method: "POST", body: JSON.stringify(remForm) });
    setRemForm({ title: "", dosage_or_note: "", schedule_time: "09:00 AM", reminder_type: "Medication" });
    showToast("Reminder added.");
    loadAll();
  };

  const updateReminderStatus = async (id, status) => {
    await apiRequest(`/api/patient/reminders/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
    loadAll();
  };

  const analyzeTextReport = async (e) => {
    e.preventDefault();
    try {
      await apiRequest("/api/patient/reports/analyze-text", { method: "POST", body: JSON.stringify(reportTextForm) });
      showToast("Report extracted and explained!");
      loadAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const uploadReportFile = async (e) => {
    e.preventDefault();
    if (!uploadFile) return;
    const fd = new FormData();
    fd.append("title", uploadFile.name);
    fd.append("file", uploadFile);
    try {
      await apiRequest("/api/patient/reports/upload", { method: "POST", body: fd });
      setUploadFile(null);
      showToast("File uploaded and analyzed!");
      loadAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const toggleReportShare = async (rep) => {
    await apiRequest(`/api/patient/reports/${rep.id}/share`, {
      method: "PATCH",
      body: JSON.stringify({ shared_with_clinician: !rep.shared_with_clinician }),
    });
    loadAll();
  };

  const hrSeries = dash.measurements.filter((m) => m.metric_type === "Heart Rate");
  const bpSeries = dash.measurements.filter((m) => m.metric_type === "Blood Pressure Systolic");
  const chartData = {
    labels: hrSeries.map((m, i) => m.recorded_at?.slice(0, 10) || `Pt ${i + 1}`),
    datasets: [
      { label: "Heart Rate (bpm)", data: hrSeries.map((m) => m.value), borderColor: "#0f766e", backgroundColor: "rgba(15,118,110,0.2)", tension: 0.3 },
      { label: "BP Systolic (mmHg)", data: bpSeries.map((m) => m.value), borderColor: "#2563eb", backgroundColor: "rgba(37,99,235,0.2)", tension: 0.3 },
    ],
  };

  const myQueueItems = (queueData.queue || []).filter((q) => q.patient_id === user.id);

  return (
    <div className="dash-layout">
      <aside className="dash-sidebar">
        <div style={{ padding: "8px 12px 16px", borderBottom: "1px solid var(--color-border)", marginBottom: 8 }}>
          <strong>{user.name}</strong>
          <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>{user.email}</div>
        </div>
        {[
          ["overview", "fa-columns", "Smart Overview"],
          ["appointments", "fa-calendar-alt", "Appointments & Queue"],
          ["reports", "fa-file-medical-alt", "AI Report Analyzer"],
          ["health", "fa-heartbeat", "Trends & Reminders"],
          ["caremind", "fa-robot", "CareMind AI History"],
          ["profile", "fa-user-shield", "Profile & Consent"],
        ].map(([id, icon, label]) => (
          <button key={id} className={`dash-tab ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
            <i className={`fas ${icon}`} /> {label}
          </button>
        ))}
        <Link to="/report-analyzer" className="btn btn-outline btn-sm" style={{ marginTop: 8 }}>
          <i className="fas fa-microscope" /> Open Full Report AI Page
        </Link>
        <Link to="/appointment" className="btn btn-primary btn-sm" style={{ marginTop: 8 }}>
          <i className="fas fa-plus" /> Book New Slot
        </Link>
      </aside>

      <main className="dash-main">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
          <h2>Welcome, {user.name}</h2>
          <span className="badge badge-completed"><i className="fas fa-bolt" /> Live WebSocket Sync Active</span>
        </div>

        {tab === "overview" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="grid-4">
              <div className="card"><div style={{ color: "var(--color-text-muted)", fontSize: "0.82rem" }}>Total Appointments</div><h2>{appointments.length}</h2></div>
              <div className="card"><div style={{ color: "var(--color-text-muted)", fontSize: "0.82rem" }}>Active Queue Tokens</div><h2>{myQueueItems.length}</h2></div>
              <div className="card"><div style={{ color: "var(--color-text-muted)", fontSize: "0.82rem" }}>Uploaded Reports</div><h2>{dash.reports.length}</h2></div>
              <div className="card"><div style={{ color: "var(--color-text-muted)", fontSize: "0.82rem" }}>Active Reminders</div><h2>{dash.reminders.filter((r) => r.status === "Scheduled").length}</h2></div>
            </div>

            {myQueueItems.length > 0 && (
              <div className="card" style={{ borderColor: "var(--color-primary)" }}>
                <h3 style={{ marginBottom: 8 }}><i className="fas fa-ticket-alt" style={{ color: "var(--color-primary)" }} /> Live Queue & Wait Estimate</h3>
                <p style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 12 }}>{queueData.confidence}</p>
                <div className="grid-2">
                  {myQueueItems.map((q) => (
                    <div key={q.id} style={{ padding: 12, borderRadius: 10, background: "var(--bg-tertiary)" }}>
                      <strong>Token #{q.token_number}</strong> — {q.doctor_name} ({q.department_name})
                      <div style={{ fontSize: "0.85rem", marginTop: 4 }}>
                        Position: <strong>#{q.queue_position}</strong> • Approx. wait: <strong>~{q.estimated_wait_mins} mins</strong> • Status: <span className="badge badge-approved">{q.queue_status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="card">
              <h3 style={{ marginBottom: 12 }}>Event Notifications</h3>
              {notifications.length === 0 ? <p style={{ color: "var(--color-text-muted)" }}>No notifications yet.</p> : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {notifications.slice(0, 5).map((n) => (
                    <div key={n.id} style={{ padding: 10, borderRadius: 8, background: "var(--bg-tertiary)", fontSize: "0.86rem" }}>
                      <strong>{n.title}</strong> — {n.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "appointments" && (
          <div className="card">
            <h3 style={{ marginBottom: 14 }}>Appointments & Prescriptions</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>ID</th><th>Token</th><th>Department</th><th>Doctor</th><th>Schedule</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {appointments.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.id}</strong></td>
                      <td>{a.token_number ? `#${a.token_number}` : "--"}</td>
                      <td>{a.department_name}</td>
                      <td>{a.doctor_name}</td>
                      <td>{a.date} @ {a.time}</td>
                      <td><span className={`badge badge-${a.status.toLowerCase()}`}>{a.status}</span></td>
                      <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button className="btn btn-outline btn-sm" onClick={() => downloadReceipt(a)}>Receipt</button>
                        {a.prescription && <button className="btn btn-accent btn-sm" onClick={() => setSelectedPresc(a)}>Rx View</button>}
                        {(a.status === "Pending" || a.status === "Approved") && (
                          <button className="btn btn-danger btn-sm" onClick={() => cancelApt(a.id)}>Cancel</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "reports" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="grid-2">
              <div className="card">
                <h3 style={{ marginBottom: 10 }}>Upload Lab Report (PDF / Image / TXT)</h3>
                <form onSubmit={uploadReportFile}>
                  <input type="file" accept=".pdf,.txt,.csv,.png,.jpg,.jpeg" className="form-control" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} style={{ marginBottom: 12 }} />
                  <button type="submit" className="btn btn-primary" disabled={!uploadFile}>Upload & Extract Report</button>
                </form>
              </div>
              <div className="card">
                <h3 style={{ marginBottom: 10 }}>Or Paste Lab Values for Instant AI Analysis</h3>
                <form onSubmit={analyzeTextReport}>
                  <input className="form-control" style={{ marginBottom: 8 }} value={reportTextForm.title} onChange={(e) => setReportTextForm({ ...reportTextForm, title: e.target.value })} required />
                  <textarea className="form-control" rows={3} value={reportTextForm.raw_text} onChange={(e) => setReportTextForm({ ...reportTextForm, raw_text: e.target.value })} required />
                  <button type="submit" className="btn btn-secondary" style={{ marginTop: 8 }}>Analyze Text Report</button>
                </form>
              </div>
            </div>

            {dash.reports.map((rep) => (
              <div key={rep.id} className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                  <div>
                    <h3>{rep.title}</h3>
                    <span style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>{rep.filename}</span>
                  </div>
                  <button className={`btn btn-sm ${rep.shared_with_clinician ? "btn-accent" : "btn-outline"}`} onClick={() => toggleReportShare(rep)}>
                    {rep.shared_with_clinician ? "Shared with Clinician ✓" : "Private (Click to Share)"}
                  </button>
                </div>
                {rep.metrics?.length > 0 && (
                  <div className="table-wrap" style={{ marginBottom: 12 }}>
                    <table className="data-table">
                      <thead><tr><th>Test</th><th>Value</th><th>Reference Range</th><th>Flag</th></tr></thead>
                      <tbody>
                        {rep.metrics.map((m, idx) => (
                          <tr key={idx}>
                            <td><strong>{m.test}</strong></td>
                            <td>{m.value} {m.unit}</td>
                            <td>{m.reference_range}</td>
                            <td><span className={`badge badge-${m.status.toLowerCase()}`}>{m.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div style={{ padding: 12, borderRadius: 8, background: "var(--bg-tertiary)", fontSize: "0.88rem", whiteSpace: "pre-line" }}>
                  {rep.explanation}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "health" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="grid-2">
              <div className="card">
                <h3 style={{ marginBottom: 10 }}>Health Measurement Trends</h3>
                <Line data={chartData} />
              </div>
              <div className="card">
                <h3 style={{ marginBottom: 10 }}>Log New Measurement</h3>
                <form onSubmit={addMeasurement}>
                  <div className="form-group">
                    <label className="form-label">Metric</label>
                    <select
                      className="form-control"
                      value={measForm.metric_type}
                      onChange={(e) => {
                        const t = e.target.value;
                        const u = t === "SpO2" ? "%" : t === "Temperature" ? "°C" : t.includes("Pressure") ? "mmHg" : "bpm";
                        setMeasForm({ ...measForm, metric_type: t, unit: u });
                      }}
                    >
                      <option value="Heart Rate">Heart Rate</option>
                      <option value="Blood Pressure Systolic">Blood Pressure Systolic</option>
                      <option value="SpO2">SpO2</option>
                      <option value="Temperature">Temperature</option>
                    </select>
                  </div>
                  <div className="grid-2">
                    <div className="form-group">
                      <label className="form-label">Value ({measForm.unit})</label>
                      <input type="number" step="0.1" className="form-control" value={measForm.value} onChange={(e) => setMeasForm({ ...measForm, value: e.target.value })} required />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Notes</label>
                      <input className="form-control" value={measForm.notes} onChange={(e) => setMeasForm({ ...measForm, notes: e.target.value })} />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary">Save Measurement</button>
                </form>
              </div>
            </div>

            <div className="card">
              <h3 style={{ marginBottom: 12 }}>Medication & Recovery Reminders</h3>
              <form onSubmit={addReminder} className="grid-4" style={{ marginBottom: 16 }}>
                <input className="form-control" placeholder="Medication / Check-in" value={remForm.title} onChange={(e) => setRemForm({ ...remForm, title: e.target.value })} required />
                <input className="form-control" placeholder="Dosage / Note" value={remForm.dosage_or_note} onChange={(e) => setRemForm({ ...remForm, dosage_or_note: e.target.value })} />
                <input className="form-control" placeholder="08:30 AM" value={remForm.schedule_time} onChange={(e) => setRemForm({ ...remForm, schedule_time: e.target.value })} required />
                <button type="submit" className="btn btn-accent">Add Reminder</button>
              </form>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {dash.reminders.map((r) => (
                  <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 10, borderRadius: 8, background: "var(--bg-tertiary)", flexWrap: "wrap", gap: 8 }}>
                    <div>
                      <strong>{r.title}</strong> ({r.schedule_time}) — <span style={{ fontSize: "0.84rem", color: "var(--color-text-muted)" }}>{r.dosage_or_note}</span>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <span className={`badge badge-${r.status === "Taken" ? "approved" : r.status === "Missed" ? "rejected" : "pending"}`}>{r.status}</span>
                      {["Taken", "Delayed", "Missed"].map((st) => (
                        <button key={st} className="btn btn-outline btn-sm" onClick={() => updateReminderStatus(r.id, st)}>{st}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "caremind" && (
          <div className="card" style={{ padding: 0, height: "72vh", overflow: "hidden" }}>
            <CareMindPanel fullPage />
          </div>
        )}

        {tab === "profile" && (
          <div className="grid-2">
            <div className="card">
              <h3 style={{ marginBottom: 12 }}>Medical History & Allergies</h3>
              <ul style={{ marginLeft: 18, marginBottom: 14 }}>
                {dash.medical_history.map((item, idx) => (
                  <li key={idx} style={{ marginBottom: 6 }}>
                    {item}{" "}
                    <button className="btn btn-outline btn-sm" style={{ padding: "1px 6px", marginLeft: 6 }} onClick={() => removeHistory(idx)}>×</button>
                  </li>
                ))}
              </ul>
              <form onSubmit={addHistory} style={{ display: "flex", gap: 8 }}>
                <input className="form-control" placeholder="Add condition or allergy..." value={historyInput} onChange={(e) => setHistoryInput(e.target.value)} />
                <button type="submit" className="btn btn-primary">Add</button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginBottom: 12 }}>Consent & Data Sharing Controls</h3>
              {[
                ["consent_ai_processing", "Allow CareMind AI to process uploaded lab reports"],
                ["consent_share_with_clinician", "Allow assigned clinicians to view shared reports & history"],
                ["consent_location_emergency", "Allow emergency GPS location sharing when triggered"],
              ].map(([key, label]) => (
                <label key={key} style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 12, cursor: "pointer" }}>
                  <input type="checkbox" checked={Boolean(dash.consent[key])} onChange={() => toggleConsent(key)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </main>

      {selectedPresc && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3>Prescription & Diagnosis — {selectedPresc.id}</h3>
            <p style={{ color: "var(--color-text-muted)", marginBottom: 12 }}>{selectedPresc.doctor_name} • {selectedPresc.department_name} • {selectedPresc.date}</p>
            <div style={{ marginBottom: 10 }}><strong>Diagnosis:</strong><div style={{ padding: 10, background: "var(--bg-tertiary)", borderRadius: 8 }}>{selectedPresc.diagnosis}</div></div>
            <div style={{ marginBottom: 10 }}><strong>Prescription:</strong><div style={{ padding: 10, background: "var(--bg-tertiary)", borderRadius: 8, whiteSpace: "pre-line" }}>{selectedPresc.prescription}</div></div>
            {selectedPresc.doctor_approved_note && (
              <div style={{ marginBottom: 10 }}><strong>Clinician-Approved Copilot Note:</strong><div style={{ padding: 10, background: "var(--bg-tertiary)", borderRadius: 8, whiteSpace: "pre-line" }}>{selectedPresc.doctor_approved_note}</div></div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button className="btn btn-outline" onClick={() => window.print()}>Print</button>
              <button className="btn btn-primary" onClick={() => setSelectedPresc(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
