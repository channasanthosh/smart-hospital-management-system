import React, { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { apiRequest } from "../api";
import IoTMonitorPanel from "../components/IoTMonitorPanel";
import { useApp } from "../context/AppContext";

const COPILOT_QUICK_PROMPTS = [
  "Check allergy & drug conflict risks",
  "Summarize shared lab report findings",
  "Draft patient follow-up & discharge instructions",
  "List key consultation questions to ask",
];

export default function DoctorDashboard() {
  const { user, setUser, showToast, liveEventTick } = useApp();
  const [tab, setTab] = useState("queue");
  const [appointments, setAppointments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [availability, setAvailability] = useState(user?.doctor_profile?.availability_status || "Available");
  const [diagModal, setDiagModal] = useState(null);
  const [historyModal, setHistoryModal] = useState(null);

  const [selectedAptId, setSelectedAptId] = useState("");
  const [copilotDraft, setCopilotDraft] = useState(null);
  const [copilotLoading, setCopilotLoading] = useState(false);
  // Assist state
  const [assistQuestion, setAssistQuestion] = useState("");
  const [assistMessages, setAssistMessages] = useState([]);

  const loadAppointments = async () => {
    try {
      const [aptRes, notifRes] = await Promise.all([
        apiRequest("/api/appointments"),
        apiRequest("/api/patient/notifications"),
      ]);
      const list = aptRes.appointments || [];
      setAppointments(list);
      setNotifications(notifRes.notifications || []);
      if (list.length > 0 && !selectedAptId) {
        setSelectedAptId(list[0].id);
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  useEffect(() => {
    if (user?.role === "doctor") loadAppointments();
  }, [user, liveEventTick]);

  if (!user || user.role !== "doctor") {
    return <Navigate to="/login/doctor" replace />;
  }

  const updateAvailability = async (status) => {
    try {
      await apiRequest("/api/doctor/availability", { method: "PATCH", body: JSON.stringify({ availability_status: status }) });
      setAvailability(status);
      setUser({ ...user, doctor_profile: { ...user.doctor_profile, availability_status: status } });
      showToast(`Availability updated to ${status}.`);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const advanceQueue = async (aptId, queue_status) => {
    await apiRequest(`/api/appointments/${aptId}`, { method: "PATCH", body: JSON.stringify({ queue_status }) });
    showToast(`Queue updated: ${queue_status}`);
    loadAppointments();
  };

  const saveConsultation = async (e) => {
    e.preventDefault();
    await apiRequest(`/api/appointments/${diagModal.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        diagnosis: diagModal.diagnosis,
        prescription: diagModal.prescription,
        status: diagModal.status,
      }),
    });
    setDiagModal(null);
    showToast("Consultation saved.");
    loadAppointments();
  };

  const openPatientHistory = async (aptId) => {
    try {
      const res = await apiRequest(`/api/doctor/patient-history/${aptId}`);
      setHistoryModal(res);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const loadCopilotForApt = async (aptId) => {
    const target = appointments.find((a) => a.id === aptId);
    if (!target) return;
    setSelectedAptId(aptId);
    setTab("copilot");
    setCopilotLoading(true);
    setAssistMessages([]);
    try {
      const res = await apiRequest(`/api/doctor/copilot/draft/${aptId}`, { method: "POST" });
      setCopilotDraft({
        ...res.draft,
        diagnosis: target.diagnosis || "",
        prescription: target.prescription || "",
        followup_reminder_title: `Follow-up review (${target.department_name})`,
        followup_reminder_time: "10:00 AM (2 Weeks)",
      });
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setCopilotLoading(false);
    }
  };

  const askConsultationAssist = async (questionOverride = null) => {
    const q = (questionOverride ?? assistQuestion).trim();
    if (!q || !copilotDraft) return;
    if (!questionOverride) setAssistQuestion("");
    setAssistMessages((prev) => [...prev, { sender: "doctor", text: q }]);
    try {
      const res = await apiRequest(`/api/doctor/copilot/assist/${copilotDraft.appointment_id}`, {
        method: "POST",
        body: JSON.stringify({ question: q }),
      });
      setAssistMessages((prev) => [...prev, { sender: "copilot", text: res.answer, disclaimer: res.disclaimer }]);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const appendAssistToNote = (text) => {
    setCopilotDraft((d) => ({
      ...d,
      consultation_note_draft: `${d.consultation_note_draft}\n\n[Copilot Assist]: ${text}`,
    }));
    showToast("Inserted into consultation note draft.");
  };

  const approveCopilot = async () => {
    try {
      await apiRequest(`/api/doctor/copilot/approve/${copilotDraft.id}`, {
        method: "POST",
        body: JSON.stringify({
          history_summary: copilotDraft.history_summary,
          consultation_note_draft: copilotDraft.consultation_note_draft,
          followup_checklist: copilotDraft.followup_checklist,
          diagnosis: copilotDraft.diagnosis,
          prescription: copilotDraft.prescription,
          followup_reminder_title: copilotDraft.followup_reminder_title,
          followup_reminder_time: copilotDraft.followup_reminder_time,
        }),
      });
      setCopilotDraft((d) => ({ ...d, approved_by_doctor: true }));
      showToast("Clinician-approved record & follow-up reminder saved!");
      loadAppointments();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="dash-layout">
      <aside className="dash-sidebar">
        <div style={{ padding: "8px 12px 16px", borderBottom: "1px solid var(--color-border)", marginBottom: 8 }}>
          <strong>{user.name}</strong>
          <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
            {user.doctor_profile?.speciality} • Room {user.doctor_profile?.room}
          </div>
        </div>
        <button className={`dash-tab ${tab === "queue" ? "active" : ""}`} onClick={() => setTab("queue")}>
          <i className="fas fa-clipboard-list" /> Clinic Queue
        </button>
        <button
          className={`dash-tab ${tab === "copilot" ? "active" : ""}`}
          onClick={() => {
            setTab("copilot");
            if (!copilotDraft && (selectedAptId || appointments[0]?.id)) {
              loadCopilotForApt(selectedAptId || appointments[0].id);
            }
          }}
        >
          <i className="fas fa-sparkles" /> Doctor AI Copilot
        </button>
        <button className={`dash-tab ${tab === "iot" ? "active" : ""}`} onClick={() => setTab("iot")}>
          <i className="fas fa-wave-square" /> IoT Vitals Monitor (Sim)
        </button>
        <button className={`dash-tab ${tab === "alerts" ? "active" : ""}`} onClick={() => setTab("alerts")}>
          <i className="fas fa-bell" /> Staff Alerts ({notifications.length})
        </button>
      </aside>

      <main className="dash-main">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 22 }}>
          <div>
            <h2>Clinician & Doctor AI Copilot Portal</h2>
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem" }}>
              {user.doctor_profile?.department_name} • Live availability syncs across waiting room & patient views
            </p>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.84rem", fontWeight: 700 }}>Status:</span>
            {["Available", "In Consultation", "Unavailable", "On Leave"].map((st) => (
              <button key={st} className={`btn btn-sm ${availability === st ? "btn-primary" : "btn-outline"}`} onClick={() => updateAvailability(st)}>
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: CLINIC QUEUE */}
        {tab === "queue" && (
          <>
            <div className="grid-3" style={{ marginBottom: 22 }}>
              <div className="card"><div className="stat-icon blue"><i className="fas fa-users" /></div><div style={{ color: "var(--color-text-muted)", fontSize: "0.84rem" }}>Total Assigned</div><h2>{appointments.length}</h2></div>
              <div className="card"><div className="stat-icon red"><i className="fas fa-hourglass-half" /></div><div style={{ color: "var(--color-text-muted)", fontSize: "0.84rem" }}>Active Queue</div><h2>{appointments.filter((a) => a.status === "Approved" || a.status === "Pending").length}</h2></div>
              <div className="card"><div className="stat-icon green"><i className="fas fa-check-circle" /></div><div style={{ color: "var(--color-text-muted)", fontSize: "0.84rem" }}>Completed Consults</div><h2>{appointments.filter((a) => a.status === "Completed").length}</h2></div>
            </div>

            <div className="card">
              <h3 style={{ marginBottom: 14 }}>Assigned Patient Queue</h3>
              {appointments.length === 0 ? (
                <p style={{ color: "var(--color-text-muted)" }}>No appointments assigned yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>ID</th><th>Token</th><th>Patient</th><th>Issue</th><th>Schedule</th><th>Queue</th><th>Status</th><th>Actions</th></tr></thead>
                    <tbody>
                      {appointments.map((apt) => (
                        <tr key={apt.id}>
                          <td><strong>{apt.id}</strong></td>
                          <td>{apt.token_number ? `#${apt.token_number}` : "--"}</td>
                          <td>{apt.patient_name}<br /><span style={{ fontSize: "0.76rem", color: "var(--color-text-muted)" }}>{apt.age}y / {apt.gender}</span></td>
                          <td>{apt.health_issue}</td>
                          <td>{apt.date} @ {apt.time}</td>
                          <td><span className="badge badge-pending">{apt.queue_status}</span></td>
                          <td><span className={`badge badge-${apt.status.toLowerCase()}`}>{apt.status}</span></td>
                          <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <button className="btn btn-secondary btn-sm" onClick={() => loadCopilotForApt(apt.id)}>
                              <i className="fas fa-sparkles" /> Open Copilot
                            </button>
                            <button className="btn btn-primary btn-sm" onClick={() => setDiagModal({ ...apt })}>Consult</button>
                            <button className="btn btn-outline btn-sm" onClick={() => openPatientHistory(apt.id)}>Timeline</button>
                            {apt.queue_status === "Waiting" && (
                              <button className="btn btn-accent btn-sm" onClick={() => advanceQueue(apt.id, "In Consultation")}>Call In</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 2: DEDICATED DOCTOR AI COPILOT WORKSPACE */}
        {tab === "copilot" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <div>
                <h3 style={{ color: "var(--color-secondary)" }}><i className="fas fa-sparkles" /> Doctor AI Copilot Workspace</h3>
                <p style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>
                  All AI summaries & note drafts require explicit clinician review and approval before entering official records.
                </p>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <select className="form-control" style={{ width: "auto" }} value={selectedAptId} onChange={(e) => loadCopilotForApt(e.target.value)}>
                  {appointments.map((a) => (
                    <option key={a.id} value={a.id}>{a.patient_name} ({a.id} • {a.date})</option>
                  ))}
                </select>
                <button className="btn btn-outline btn-sm" onClick={() => loadCopilotForApt(selectedAptId)}>Regenerate</button>
              </div>
            </div>

            {copilotLoading && (
              <div className="card" style={{ textAlign: "center", padding: 30 }}>Generating Copilot clinical brief...</div>
            )}

            {!copilotLoading && copilotDraft && (
              <>
                {/* 1. Allergy & Medication Warning Display */}
                <div className="grid-2">
                  <div className="card" style={{ background: "var(--color-danger-soft)", borderColor: "var(--color-danger)" }}>
                    <h4 style={{ color: "var(--color-danger)", marginBottom: 6 }}><i className="fas fa-exclamation-triangle" /> Allergy Warnings</h4>
                    <p style={{ fontSize: "0.88rem", fontWeight: 600 }}>
                      {copilotDraft.allergy_alerts?.length ? copilotDraft.allergy_alerts.join(", ") : "No declared drug or food allergies."}
                    </p>
                  </div>
                  <div className="card" style={{ background: "var(--bg-tertiary)" }}>
                    <h4 style={{ marginBottom: 6 }}><i className="fas fa-pills" style={{ color: "var(--color-primary)" }} /> Medication & Regimen Warnings</h4>
                    <p style={{ fontSize: "0.86rem" }}>
                      {copilotDraft.medication_warnings?.length ? copilotDraft.medication_warnings.join(" • ") : "No prior medications recorded."}
                    </p>
                  </div>
                </div>

                {/* 2. AI Patient History Summary + Previous Report Summaries */}
                <div className="grid-2">
                  <div className="card">
                    <h4 style={{ marginBottom: 8 }}>AI-Generated Patient History Summary</h4>
                    <textarea className="form-control" rows={4} value={copilotDraft.history_summary} onChange={(e) => setCopilotDraft({ ...copilotDraft, history_summary: e.target.value })} />
                    <h4 style={{ margin: "14px 0 6px" }}>Patient Visit & Report Timeline</h4>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 210, overflowY: "auto" }}>
                      {(copilotDraft.visit_timeline || []).map((ev, idx) => (
                        <div key={idx} style={{ fontSize: "0.82rem", borderLeft: "3px solid var(--color-primary)", paddingLeft: 10 }}>
                          <strong>{ev.date} • {ev.type}</strong>
                          <div>{ev.title}</div>
                          <div style={{ color: "var(--color-text-muted)" }}>{ev.detail}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="card">
                    <h4 style={{ marginBottom: 8 }}>Previous Shared Report Summaries ({copilotDraft.previous_report_summaries?.length || 0})</h4>
                    {(!copilotDraft.previous_report_summaries || copilotDraft.previous_report_summaries.length === 0) ? (
                      <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>No consent-shared reports uploaded by this patient.</p>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {copilotDraft.previous_report_summaries.map((rep) => (
                          <div key={rep.id} style={{ padding: 10, borderRadius: 10, background: "var(--bg-primary)", border: "1px solid var(--color-border)", fontSize: "0.83rem" }}>
                            <strong>{rep.title}</strong>
                            {rep.abnormal_metrics?.length > 0 && (
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "6px 0" }}>
                                {rep.abnormal_metrics.map((m, i) => (
                                  <span key={i} className={`badge badge-${m.status.toLowerCase()}`}>{m.test}: {m.value} {m.unit} ({m.status})</span>
                                ))}
                              </div>
                            )}
                            <div style={{ color: "var(--color-text-muted)" }}>{rep.explanation}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    <h4 style={{ margin: "14px 0 6px" }}>Active Follow-Up Reminders</h4>
                    {(copilotDraft.existing_reminders || []).length === 0 ? (
                      <p style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>No active reminders on patient profile.</p>
                    ) : (
                      copilotDraft.existing_reminders.map((r) => (
                        <div key={r.id} style={{ fontSize: "0.82rem", padding: "6px 8px", background: "var(--bg-tertiary)", borderRadius: 6, marginBottom: 4 }}>
                          <strong>{r.title}</strong> ({r.schedule_time}) — <span className="badge badge-pending">{r.status}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 3. Consultation Note Draft + Live AI Assistance During Consultation */}
                <div className="grid-2">
                  <div className="card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <h4>Consultation Note Draft & Follow-Up</h4>
                      <span className={`badge ${copilotDraft.approved_by_doctor ? "badge-approved" : "badge-pending"}`}>
                        {copilotDraft.approved_by_doctor ? "Approved & Saved ✓" : "Draft Pending Review"}
                      </span>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Consultation Note</label>
                      <textarea className="form-control" rows={5} value={copilotDraft.consultation_note_draft} onChange={(e) => setCopilotDraft({ ...copilotDraft, consultation_note_draft: e.target.value })} />
                    </div>
                    <div className="grid-2">
                      <div className="form-group">
                        <label className="form-label">Final Diagnosis (Optional)</label>
                        <input className="form-control" value={copilotDraft.diagnosis} onChange={(e) => setCopilotDraft({ ...copilotDraft, diagnosis: e.target.value })} placeholder="Clinician diagnosis..." />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Prescription (Optional)</label>
                        <input className="form-control" value={copilotDraft.prescription} onChange={(e) => setCopilotDraft({ ...copilotDraft, prescription: e.target.value })} placeholder="Medication & dosage..." />
                      </div>
                    </div>
                    <div className="grid-2">
                      <div className="form-group">
                        <label className="form-label">Create Follow-Up Reminder</label>
                        <input className="form-control" value={copilotDraft.followup_reminder_title} onChange={(e) => setCopilotDraft({ ...copilotDraft, followup_reminder_title: e.target.value })} />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Reminder Timing</label>
                        <input className="form-control" value={copilotDraft.followup_reminder_time} onChange={(e) => setCopilotDraft({ ...copilotDraft, followup_reminder_time: e.target.value })} />
                      </div>
                    </div>
                    <button className="btn btn-accent" style={{ width: "100%" }} onClick={approveCopilot}>
                      <i className="fas fa-check-double" /> Approve Note & Save Follow-Up Reminder
                    </button>
                  </div>

                  <div className="card" style={{ display: "flex", flexDirection: "column" }}>
                    <h4 style={{ marginBottom: 8 }}><i className="fas fa-comment-medical" style={{ color: "var(--color-secondary)" }} /> AI Assistance During Consultation</h4>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                      {COPILOT_QUICK_PROMPTS.map((qp) => (
                        <button key={qp} className="btn btn-outline btn-sm" style={{ fontSize: "0.75rem" }} onClick={() => askConsultationAssist(qp)}>
                          {qp}
                        </button>
                      ))}
                    </div>
                    <div style={{ flex: 1, minHeight: 180, maxHeight: 260, overflowY: "auto", padding: 10, borderRadius: 10, background: "var(--bg-primary)", border: "1px solid var(--color-border)", marginBottom: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                      {assistMessages.length === 0 && (
                        <div style={{ color: "var(--color-text-muted)", fontSize: "0.84rem" }}>
                          Ask a consultation question or click a quick prompt above to check allergies, shared reports, or draft discharge instructions.
                        </div>
                      )}
                      {assistMessages.map((msg, i) => (
                        <div key={i} style={{ padding: 10, borderRadius: 10, background: msg.sender === "doctor" ? "var(--color-secondary-soft)" : "var(--bg-secondary)", border: "1px solid var(--color-border)", fontSize: "0.84rem" }}>
                          <strong>{msg.sender === "doctor" ? "Clinician:" : "Copilot Assist:"}</strong> {msg.text}
                          {msg.sender === "copilot" && (
                            <div style={{ marginTop: 6 }}>
                              <button className="btn btn-outline btn-sm" style={{ fontSize: "0.72rem", padding: "2px 8px" }} onClick={() => appendAssistToNote(msg.text)}>
                                + Insert into Note
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    <form onSubmit={(e) => { e.preventDefault(); askConsultationAssist(); }} style={{ display: "flex", gap: 8 }}>
                      <input className="form-control" placeholder="Ask Copilot during consultation..." value={assistQuestion} onChange={(e) => setAssistQuestion(e.target.value)} />
                      <button type="submit" className="btn btn-secondary">Ask</button>
                    </form>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: IOT PATIENT MONITORING SIMULATOR */}
        {tab === "iot" && <IoTMonitorPanel />}

        {/* TAB 4: STAFF ALERTS */}
        {tab === "alerts" && (
          <div className="card">
            <h3 style={{ marginBottom: 12 }}>Real-Time Staff & IoT Alerts</h3>
            {notifications.length === 0 ? <p style={{ color: "var(--color-text-muted)" }}>No staff alerts yet.</p> : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {notifications.map((n) => (
                  <div key={n.id} style={{ padding: 12, borderRadius: 10, background: "var(--bg-tertiary)" }}>
                    <strong>{n.title}</strong>
                    <div style={{ fontSize: "0.86rem", marginTop: 4 }}>{n.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Consultation Modal */}
      {diagModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3>Update Consultation — {diagModal.patient_name}</h3>
            <form onSubmit={saveConsultation} style={{ marginTop: 12 }}>
              <div className="form-group">
                <label className="form-label">Clinical Diagnosis</label>
                <textarea className="form-control" rows={3} value={diagModal.diagnosis || ""} onChange={(e) => setDiagModal({ ...diagModal, diagnosis: e.target.value })} required />
              </div>
              <div className="form-group">
                <label className="form-label">Prescribed Treatments / Medications</label>
                <textarea className="form-control" rows={3} value={diagModal.prescription || ""} onChange={(e) => setDiagModal({ ...diagModal, prescription: e.target.value })} required />
              </div>
              <div className="form-group">
                <label className="form-label">Status</label>
                <select className="form-control" value={diagModal.status} onChange={(e) => setDiagModal({ ...diagModal, status: e.target.value })}>
                  <option value="Completed">Completed / Discharged</option>
                  <option value="Approved">Keep Approved</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="btn btn-outline" onClick={() => setDiagModal(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Record</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Patient Timeline Modal */}
      {historyModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3>Patient Timeline — {historyModal.patient.name}</h3>
            <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: 12 }}>
              {historyModal.patient.age}y / {historyModal.patient.gender} • {historyModal.patient.phone}
            </p>
            <h4>Allergies & Chronic Conditions</h4>
            <ul style={{ marginLeft: 18, marginBottom: 12 }}>
              {historyModal.patient.medical_history.map((m, i) => <li key={i}>{m}</li>)}
            </ul>
            <h4>Past Consultations ({historyModal.past_consultations.length})</h4>
            {historyModal.past_consultations.map((pc) => (
              <div key={pc.id} style={{ padding: 10, borderRadius: 8, background: "var(--bg-tertiary)", marginTop: 8, fontSize: "0.84rem" }}>
                <strong>{pc.date} — {pc.doctor_name} ({pc.department_name})</strong>
                <div>Dx: {pc.diagnosis} | Rx: {pc.prescription}</div>
              </div>
            ))}
            <h4 style={{ marginTop: 12 }}>Consent-Shared Lab Reports ({historyModal.shared_reports.length})</h4>
            {historyModal.shared_reports.map((r) => (
              <div key={r.id} style={{ padding: 10, borderRadius: 8, background: "var(--bg-tertiary)", marginTop: 8, fontSize: "0.84rem" }}>
                <strong>{r.title}</strong>
                <div>{r.explanation}</div>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
              <button className="btn btn-primary" onClick={() => setHistoryModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
