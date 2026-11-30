import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api";
import { useApp } from "../context/AppContext";

export default function LiveBoardPage() {
  const { user, liveEventTick, lastWsEvent } = useApp();
  const [board, setBoard] = useState(null);
  const [emergencies, setEmergencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadBoard = async () => {
    try {
      setError("");
      const data = await apiRequest("/api/ops/live-board");
      setBoard(data);
      if (user && (user.role === "admin" || user.role === "doctor")) {
        const emg = await apiRequest("/api/ops/emergencies");
        setEmergencies(emg.emergencies || []);
      }
    } catch (err) {
      setError(err.message || "Failed to load live hospital board.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBoard();
  }, [liveEventTick, user]);

  const inConsultation = (board?.queue || []).filter((q) => q.queue_status === "In Consultation");
  const waitingQueue = (board?.queue || []).filter((q) => q.queue_status === "Waiting");

  return (
    <div>
      <div className="page-banner">
        <div className="container" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <span className="badge badge-approved" style={{ marginBottom: 8 }}>
              <i className="fas fa-broadcast-tower" /> Real-Time WebSocket Signage
            </span>
            <h1>Live Queue & Hospital Operations Board</h1>
            <p style={{ color: "var(--color-text-muted)" }}>
              Waiting room digital signage, clinician availability, bed capacity, and emergency status updated automatically.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {lastWsEvent && (
              <span className="badge badge-completed">Last live event: {lastWsEvent.event}</span>
            )}
            <button className="btn btn-outline btn-sm" onClick={loadBoard}>
              <i className="fas fa-sync-alt" /> Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="container" style={{ paddingBottom: 48 }}>
        {loading && (
          <div className="card" style={{ textAlign: "center", padding: 36 }}>
            <i className="fas fa-spinner fa-spin" style={{ fontSize: "1.6rem", color: "var(--color-primary)" }} />
            <p style={{ marginTop: 10 }}>Loading live hospital telemetry...</p>
          </div>
        )}

        {error && (
          <div className="card" style={{ borderColor: "var(--color-danger)", color: "var(--color-danger)" }}>
            <strong>Error:</strong> {error}
          </div>
        )}

        {!loading && board && (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {/* Emergency Alert Banner */}
            {board.active_emergencies_count > 0 && (
              <div className="card" style={{ background: "var(--color-danger-soft)", borderColor: "var(--color-danger)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <strong style={{ color: "var(--color-danger)", fontSize: "1.05rem" }}>
                      <i className="fas fa-exclamation-triangle" /> {board.active_emergencies_count} Active Emergency Case(s)
                    </strong>
                    <div style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginTop: 4 }}>
                      Staff dashboards receive instant WebSocket emergency alerts when SOS requests arrive.
                    </div>
                  </div>
                  <Link to="/contact" className="btn btn-danger btn-sm">Open Emergency Dispatch</Link>
                </div>
                {emergencies.filter((e) => e.status !== "Resolved").length > 0 && (
                  <div style={{ marginTop: 12, display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {emergencies.filter((e) => e.status !== "Resolved").slice(0, 3).map((em) => (
                      <div key={em.id} style={{ padding: "8px 12px", background: "var(--bg-secondary)", borderRadius: 8, fontSize: "0.82rem", border: "1px solid var(--color-border)" }}>
                        <strong>{em.id}</strong> ({em.severity}) — {em.status} • {em.patient_name}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Waiting Room Digital Signage */}
            <div className="grid-2">
              <div className="card" style={{ borderColor: "var(--color-primary)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <h3><i className="fas fa-tv" style={{ color: "var(--color-primary)" }} /> Now Serving (In Consultation)</h3>
                  <span className="badge badge-approved">Live</span>
                </div>
                {inConsultation.length === 0 ? (
                  <p style={{ color: "var(--color-text-muted)" }}>No patient currently called into consultation rooms.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {inConsultation.map((q) => (
                      <div key={q.id} style={{ padding: 14, borderRadius: 12, background: "var(--color-primary-soft)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--color-primary)" }}>Token #{q.token_number}</div>
                          <div style={{ fontSize: "0.86rem" }}>{q.doctor_name} • {q.department_name}</div>
                        </div>
                        <span className="badge badge-approved">In Consultation</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <h3><i className="fas fa-users" style={{ color: "var(--color-secondary)" }} /> Waiting Queue</h3>
                  <span className="badge badge-pending">{waitingQueue.length} Waiting</span>
                </div>
                <p style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 12 }}>{board.confidence}</p>
                {waitingQueue.length === 0 ? (
                  <p style={{ color: "var(--color-text-muted)" }}>Queue is currently clear.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Token</th><th>Department</th><th>Doctor</th><th>Est. Wait</th></tr></thead>
                      <tbody>
                        {waitingQueue.map((q) => (
                          <tr key={q.id}>
                            <td><strong>#{q.token_number}</strong></td>
                            <td>{q.department_name}</td>
                            <td>{q.doctor_name}</td>
                            <td>~{q.estimated_wait_mins} mins</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Doctor Live Status & Bed Tracking */}
            <div className="grid-2">
              <div className="card">
                <h3 style={{ marginBottom: 14 }}><i className="fas fa-user-md" style={{ color: "var(--color-secondary)" }} /> Clinician Live Status</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {board.doctors.map((d) => (
                    <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: 10, background: "var(--bg-primary)", border: "1px solid var(--color-border)" }}>
                      <div>
                        <strong>{d.name}</strong> <span style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>({d.department_name} • Room {d.room})</span>
                      </div>
                      <span className={`badge badge-${d.availability_status === "Available" ? "available" : d.availability_status.includes("Consult") ? "consulting" : "rejected"}`}>
                        {d.availability_status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <h3><i className="fas fa-bed" style={{ color: "var(--color-accent)" }} /> Bed & ICU Tracking</h3>
                  <span className="badge badge-sim">{board.beds_demo_label}</span>
                </div>
                <div className="grid-2" style={{ gap: 12, marginTop: 12 }}>
                  <div className="card" style={{ padding: 14 }}><div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>Available</div><h2 style={{ color: "var(--color-accent)" }}>{board.bed_counts.Available}</h2></div>
                  <div className="card" style={{ padding: 14 }}><div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>Occupied</div><h2 style={{ color: "var(--color-danger)" }}>{board.bed_counts.Occupied}</h2></div>
                  <div className="card" style={{ padding: 14 }}><div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>Reserved</div><h2 style={{ color: "var(--color-warning)" }}>{board.bed_counts.Reserved}</h2></div>
                  <div className="card" style={{ padding: 14 }}><div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>Cleaning</div><h2 style={{ color: "var(--color-secondary)" }}>{board.bed_counts.Cleaning}</h2></div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
