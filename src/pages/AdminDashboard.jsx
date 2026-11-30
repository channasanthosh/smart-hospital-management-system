import React, { useEffect, useState } from "react";
import { Bar } from "react-chartjs-2";
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend } from "chart.js";
import { Navigate } from "react-router-dom";
import { apiRequest } from "../api";
import EmergencyMap from "../components/EmergencyMap";
import IoTMonitorPanel from "../components/IoTMonitorPanel";
import { useApp } from "../context/AppContext";

ChartJS.register(BarElement, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

export default function AdminDashboard() {
  const { user, overview, refreshOverview, showToast, liveEventTick } = useApp();
  const [tab, setTab] = useState("digital-twin");
  const [appointments, setAppointments] = useState([]);
  const [beds, setBeds] = useState([]);
  const [pharmacy, setPharmacy] = useState([]);
  const [emergencies, setEmergencies] = useState([]);
  const [patients, setPatients] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [docForm, setDocForm] = useState({ name: "", email: "", password: "password123", dept_id: "dept-1", speciality: "", room: "", timing: "09:00 AM - 02:00 PM" });

  const loadAdminData = async () => {
    try {
      const [aptRes, bedRes, phRes, emgRes, ptRes, anaRes, logRes] = await Promise.all([
        apiRequest("/api/appointments"),
        apiRequest("/api/ops/beds"),
        apiRequest("/api/ops/pharmacy"),
        apiRequest("/api/ops/emergencies"),
        apiRequest("/api/ops/admin/patients"),
        apiRequest("/api/ops/analytics"),
        apiRequest("/api/ops/admin/audit-logs"),
      ]);
      setAppointments(aptRes.appointments || []);
      setBeds(bedRes.beds || []);
      setPharmacy(phRes.items || []);
      setEmergencies(emgRes.emergencies || []);
      setPatients(ptRes.patients || []);
      setAnalytics(anaRes);
      setAuditLogs(logRes.logs || []);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  useEffect(() => {
    if (user?.role === "admin") loadAdminData();
  }, [user, liveEventTick]);

  if (!user || user.role !== "admin") {
    return <Navigate to="/login/admin" replace />;
  }

  const updateBedStatus = async (bedId, status) => {
    await apiRequest(`/api/ops/beds/${bedId}`, { method: "PATCH", body: JSON.stringify({ status, assigned_note: status === "Available" ? "" : "Staff updated" }) });
    showToast(`Bed updated to ${status}`);
    loadAdminData();
  };

  const updatePharmacyStock = async (item, delta) => {
    const nextQty = Math.max(0, item.stock_qty + delta);
    await apiRequest(`/api/ops/pharmacy/${item.id}`, { method: "PATCH", body: JSON.stringify({ stock_qty: nextQty }) });
    loadAdminData();
  };

  const updateAptStatus = async (id, status) => {
    await apiRequest(`/api/appointments/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
    showToast(`Appointment ${id} -> ${status}`);
    loadAdminData();
  };

  const updateEmergencyStatus = async (emg, status) => {
    const simStep =
      status === "Dispatched"
        ? { ambulance_status: "SIMULATED DISPATCH: Ambulance En Route (ETA 6 mins)", ambulance_lat: 17.444, ambulance_lng: 78.389 }
        : status === "Resolved"
        ? { ambulance_status: "SIMULATED DISPATCH: Case Closed / Unit Returned" }
        : { ambulance_status: "SIMULATED DISPATCH: Acknowledged by ER Desk" };
    await apiRequest(`/api/ops/emergencies/${emg.id}`, { method: "PATCH", body: JSON.stringify({ status, ...simStep }) });
    showToast(`Emergency ${emg.id} -> ${status}`);
    loadAdminData();
  };

  const addDoctor = async (e) => {
    e.preventDefault();
    await apiRequest("/api/ops/admin/doctors", { method: "POST", body: JSON.stringify(docForm) });
    setDocForm({ ...docForm, name: "", email: "", speciality: "", room: "" });
    showToast("Doctor added to database.");
    refreshOverview();
  };

  const deleteDoctor = async (id) => {
    if (!window.confirm("Delete this doctor?")) return;
    await apiRequest(`/api/ops/admin/doctors/${id}`, { method: "DELETE" });
    refreshOverview();
  };

  const deptChartData = {
    labels: (analytics?.department_demand || []).map((d) => d.department),
    datasets: [
      { label: "Recorded Appointments", data: (analytics?.department_demand || []).map((d) => d.recorded_appointments), backgroundColor: "rgba(15, 118, 110, 0.75)" },
      { label: "Projected Weekly Demand (Demo)", data: (analytics?.department_demand || []).map((d) => d.projected_weekly_demand), backgroundColor: "rgba(37, 99, 235, 0.45)" },
    ],
  };

  return (
    <div className="dash-layout">
      <aside className="dash-sidebar">
        <div style={{ padding: "8px 12px 16px", borderBottom: "1px solid var(--color-border)", marginBottom: 8 }}>
          <strong>Hospital Digital Twin</strong>
          <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>Admin Operations Console</div>
        </div>
        {[
          ["digital-twin", "fa-chart-pie", "Live Intelligence & Beds"],
          ["emergencies", "fa-ambulance", "Emergency Dispatch"],
          ["appointments", "fa-calendar-check", "Appointments & Queue"],
          ["pharmacy", "fa-pills", "Pharmacy Stock"],
          ["iot", "fa-wave-square", "IoT Vitals Simulator"],
          ["registry", "fa-user-md", "Doctors & Patients"],
          ["audit", "fa-shield-alt", "Security Audit Logs"],
        ].map(([id, icon, label]) => (
          <button key={id} className={`dash-tab ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
            <i className={`fas ${icon}`} /> {label}
          </button>
        ))}
      </aside>

      <main className="dash-main">
        {tab === "digital-twin" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="grid-4">
              <div className="card"><div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>Doctors / Depts</div><h2>{overview.doctors.length} / {overview.departments.length}</h2></div>
              <div className="card"><div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>Bed Occupancy (Demo)</div><h2>{analytics?.bed_occupancy_rate ?? 0}%</h2></div>
              <div className="card"><div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>Active Emergencies</div><h2 style={{ color: "var(--color-danger)" }}>{analytics?.active_emergencies_count ?? 0}</h2></div>
              <div className="card"><div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>Low Pharmacy Stock</div><h2 style={{ color: "var(--color-warning)" }}>{analytics?.low_stock_items_count ?? 0}</h2></div>
            </div>

            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <h3>Predictive & Operational Demand</h3>
                <span className="badge badge-sim">Decision Support / Demo Forecast</span>
              </div>
              <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", marginBottom: 12 }}>{analytics?.disclaimer}</p>
              <Bar data={deptChartData} />
            </div>

            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <h3>Bed & ICU Resource Status</h3>
                <span className="badge badge-sim">Demo Simulation / Staff-Driven Updates</span>
              </div>
              <div className="grid-4">
                {beds.map((b) => (
                  <div key={b.id} style={{ padding: 12, borderRadius: 10, border: "1px solid var(--color-border)", background: "var(--bg-primary)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <strong>{b.bed_number}</strong>
                      <span className={`badge badge-${b.status.toLowerCase()}`}>{b.status}</span>
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 8 }}>{b.ward} • {b.bed_type}</div>
                    <select className="form-control" style={{ padding: "4px 8px", fontSize: "0.8rem" }} value={b.status} onChange={(e) => updateBedStatus(b.id, e.target.value)}>
                      {["Available", "Occupied", "Reserved", "Cleaning"].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "emergencies" && (
          <div className="grid-2">
            <div className="card">
              <h3 style={{ marginBottom: 12 }}>Incoming SOS Requests</h3>
              {emergencies.length === 0 ? <p style={{ color: "var(--color-text-muted)" }}>No emergency cases recorded.</p> : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {emergencies.map((em) => (
                    <div key={em.id} style={{ padding: 12, borderRadius: 10, background: "var(--bg-tertiary)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <strong>{em.id} — {em.patient_name} ({em.phone})</strong>
                        <span className="badge badge-high">{em.status}</span>
                      </div>
                      <p style={{ fontSize: "0.85rem", margin: "6px 0" }}>{em.description}</p>
                      <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 8 }}>{em.ambulance_status}</div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {["Acknowledged", "Dispatched", "Resolved"].map((st) => (
                          <button key={st} className="btn btn-outline btn-sm" onClick={() => updateEmergencyStatus(em, st)}>{st}</button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="card">
              <h3 style={{ marginBottom: 12 }}>Live Dispatch Map</h3>
              <EmergencyMap emergencies={emergencies} />
            </div>
          </div>
        )}

        {tab === "appointments" && (
          <div className="card">
            <h3 style={{ marginBottom: 12 }}>Global Appointment Moderation</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>ID</th><th>Token</th><th>Patient</th><th>Dept / Doctor</th><th>Schedule</th><th>Booked Via</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {appointments.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.id}</strong></td>
                      <td>#{a.token_number || "--"}</td>
                      <td>{a.patient_name}</td>
                      <td>{a.department_name} / {a.doctor_name}</td>
                      <td>{a.date} @ {a.time}</td>
                      <td><span className="badge badge-completed">{a.booked_via}</span></td>
                      <td><span className={`badge badge-${a.status.toLowerCase()}`}>{a.status}</span></td>
                      <td style={{ display: "flex", gap: 6 }}>
                        {a.status === "Pending" && (
                          <>
                            <button className="btn btn-accent btn-sm" onClick={() => updateAptStatus(a.id, "Approved")}>Approve</button>
                            <button className="btn btn-danger btn-sm" onClick={() => updateAptStatus(a.id, "Rejected")}>Reject</button>
                          </>
                        )}
                        {a.status === "Approved" && (
                          <button className="btn btn-danger btn-sm" onClick={() => updateAptStatus(a.id, "Cancelled")}>Cancel</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "pharmacy" && (
          <div className="card">
            <h3 style={{ marginBottom: 12 }}>Pharmacy Inventory & Low-Stock Alerts</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Medicine</th><th>Category</th><th>Stock</th><th>Reorder Threshold</th><th>Alert</th><th>Adjust</th></tr></thead>
                <tbody>
                  {pharmacy.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td>
                      <td>{p.category}</td>
                      <td>{p.stock_qty} {p.unit}</td>
                      <td>{p.reorder_level} {p.unit}</td>
                      <td>{p.low_stock ? <span className="badge badge-high">Low Stock</span> : <span className="badge badge-normal">Healthy</span>}</td>
                      <td style={{ display: "flex", gap: 6 }}>
                        <button className="btn btn-outline btn-sm" onClick={() => updatePharmacyStock(p, -5)}>-5</button>
                        <button className="btn btn-primary btn-sm" onClick={() => updatePharmacyStock(p, 20)}>+20 Restock</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "iot" && <IoTMonitorPanel />}

        {tab === "registry" && (
          <div className="grid-2">
            <div className="card">
              <h3 style={{ marginBottom: 12 }}>Add & Manage Doctors</h3>
              <form onSubmit={addDoctor} style={{ marginBottom: 16 }}>
                <div className="grid-2">
                  <input className="form-control" placeholder="Doctor Name" value={docForm.name} onChange={(e) => setDocForm({ ...docForm, name: e.target.value })} required />
                  <input className="form-control" type="email" placeholder="Email" value={docForm.email} onChange={(e) => setDocForm({ ...docForm, email: e.target.value })} required />
                </div>
                <div className="grid-3" style={{ marginTop: 8 }}>
                  <select className="form-control" value={docForm.dept_id} onChange={(e) => setDocForm({ ...docForm, dept_id: e.target.value })}>
                    {overview.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                  <input className="form-control" placeholder="Speciality" value={docForm.speciality} onChange={(e) => setDocForm({ ...docForm, speciality: e.target.value })} required />
                  <input className="form-control" placeholder="Room" value={docForm.room} onChange={(e) => setDocForm({ ...docForm, room: e.target.value })} required />
                </div>
                <button type="submit" className="btn btn-primary btn-sm" style={{ marginTop: 10 }}>Add Doctor</button>
              </form>
              <div style={{ maxHeight: 320, overflowY: "auto" }}>
                {overview.doctors.map((d) => (
                  <div key={d.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--color-border)", fontSize: "0.85rem" }}>
                    <div><strong>{d.name}</strong> ({d.department_name}) — {d.availability_status}</div>
                    <button className="btn btn-danger btn-sm" onClick={() => deleteDoctor(d.id)}>Delete</button>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h3 style={{ marginBottom: 12 }}>Registered Patients ({patients.length})</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Name</th><th>Email</th><th>Demographics</th><th>History</th></tr></thead>
                  <tbody>
                    {patients.map((p) => (
                      <tr key={p.id}>
                        <td><strong>{p.name}</strong></td>
                        <td>{p.email}</td>
                        <td>{p.age}y / {p.gender}</td>
                        <td>{(p.medical_history || []).join(", ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "audit" && (
          <div className="card">
            <h3 style={{ marginBottom: 12 }}>Security & Clinical Audit Logs</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
                <tbody>
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td>{l.created_at?.slice(0, 19).replace("T", " ")}</td>
                      <td>{l.actor_id}</td>
                      <td>{l.actor_role}</td>
                      <td><strong>{l.action}</strong></td>
                      <td>{l.target_type} {l.target_id}</td>
                      <td>{l.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
