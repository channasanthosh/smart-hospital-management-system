import React, { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { apiRequest } from "../api";
import { CareMindPanel } from "../components/CareMindWidget";
import EmergencyMap from "../components/EmergencyMap";
import { useApp } from "../context/AppContext";

export function DepartmentsPage() {
  const { overview } = useApp();
  return (
    <div>
      <div className="page-banner">
        <div className="container">
          <h1>Medical Departments</h1>
          <p style={{ color: "var(--color-text-muted)" }}>Select any specialty to auto-match symptoms and schedule a consultation.</p>
        </div>
      </div>
      <div className="container" style={{ paddingBottom: 40 }}>
        <div className="grid-3">
          {overview.departments.map((d) => (
            <Link key={d.id} to={`/appointment?issue=${encodeURIComponent(d.issue)}`} className="card card-hover">
              <div className="stat-icon teal"><i className={`fas ${d.icon}`} /></div>
              <h3>{d.name}</h3>
              <p style={{ fontSize: "0.82rem", color: "var(--color-secondary)", fontWeight: 700, margin: "4px 0 8px" }}>Treats: {d.issue}</p>
              <p style={{ fontSize: "0.88rem", color: "var(--color-text-muted)" }}>{d.description}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DoctorsPage() {
  const { overview } = useApp();
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [deptId, setDeptId] = useState(params.get("deptId") || "all");

  const filtered = overview.doctors.filter((doc) => {
    const matchesSearch =
      doc.name.toLowerCase().includes(search.toLowerCase()) ||
      doc.speciality.toLowerCase().includes(search.toLowerCase());
    const matchesDept = deptId === "all" || doc.dept_id === deptId;
    return matchesSearch && matchesDept;
  });

  return (
    <div>
      <div className="page-banner">
        <div className="container">
          <h1>Our Medical Specialists</h1>
          <p style={{ color: "var(--color-text-muted)" }}>Live clinician availability status synced in real time.</p>
        </div>
      </div>
      <div className="container" style={{ paddingBottom: 40 }}>
        <div className="card grid-2" style={{ marginBottom: 24 }}>
          <input className="form-control" placeholder="Search doctor by name or speciality..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="form-control" value={deptId} onChange={(e) => setDeptId(e.target.value)}>
            <option value="all">All Departments</option>
            {overview.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>

        <div className="grid-3">
          {filtered.map((doc) => (
            <div key={doc.id} className="card card-hover" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <span className="badge badge-completed">{doc.department_name}</span>
                  <span className={`badge badge-${doc.availability_status === "Available" ? "available" : doc.availability_status === "Consulting" ? "consulting" : "rejected"}`}>
                    {doc.availability_status}
                  </span>
                </div>
                <h3>{doc.name}</h3>
                <p style={{ color: "var(--color-text-muted)", fontSize: "0.88rem", marginBottom: 10 }}>{doc.speciality} • Room {doc.room}</p>
                <div style={{ fontSize: "0.84rem", color: "var(--color-text-muted)", marginBottom: 14 }}>
                  <i className="fas fa-star" style={{ color: "#fbbf24" }} /> <strong>{doc.rating}</strong> / 5.0 &nbsp;•&nbsp; <i className="far fa-clock" /> {doc.timing}
                </div>
              </div>
              <Link to={`/appointment?docId=${doc.id}`} className="btn btn-primary" style={{ width: "100%" }}>Book Consultation</Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ServicesPage() {
  const { overview } = useApp();
  return (
    <div>
      <div className="page-banner">
        <div className="container">
          <h1>Hospital Services</h1>
          <p style={{ color: "var(--color-text-muted)" }}>Clinical procedures, diagnostic imaging, and 24/7 emergency response.</p>
        </div>
      </div>
      <div className="container" style={{ paddingBottom: 40 }}>
        <div className="grid-3">
          {overview.services.map((s) => (
            <div key={s.id} className="card card-hover" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <span className="badge badge-completed" style={{ marginBottom: 12 }}>{s.department_name}</span>
                <h3>{s.name}</h3>
                <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", margin: "8px 0 16px" }}>{s.description}</p>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--color-border)", paddingTop: 12 }}>
                <strong style={{ color: "var(--color-primary)", fontSize: "1.05rem" }}>Est. {s.cost}</strong>
                <Link to="/appointment" className="btn btn-outline btn-sm">Schedule</Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CareMindPage() {
  const location = useLocation();
  const initialPrompt = location.state?.initialPrompt || "";
  return (
    <div className="container" style={{ padding: "28px 0" }}>
      <div className="card" style={{ padding: 0, height: "80vh", overflow: "hidden", boxShadow: "var(--shadow-lg)" }}>
        <CareMindPanel fullPage initialPrompt={initialPrompt} />
      </div>
    </div>
  );
}

export function ContactEmergencyPage() {
  const { overview, user, showToast, liveEventTick } = useApp();
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [desc, setDesc] = useState("");
  const [severity, setSeverity] = useState("High");
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [shareLocation, setShareLocation] = useState(false);
  const [coords, setCoords] = useState({ lat: null, lng: null });
  const [emergencies, setEmergencies] = useState([]);

  const loadEmergencies = () => {
    if (!user) return;
    apiRequest("/api/ops/emergencies").then((r) => setEmergencies(r.emergencies || [])).catch(() => {});
  };

  useEffect(() => {
    loadEmergencies();
  }, [user, liveEventTick]);

  const requestBrowserLocation = () => {
    if (!navigator.geolocation) {
      setCoords({ lat: 17.445, lng: 78.387 });
      setShareLocation(true);
      showToast("Simulated demo coordinates attached (geolocation unavailable).");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setShareLocation(true);
        showToast("Location attached with your permission.");
      },
      () => {
        setCoords({ lat: 17.445, lng: 78.387 });
        setShareLocation(true);
        showToast("Using demo location coordinates (permission fallback).");
      }
    );
  };

  const handleSos = async (e) => {
    e.preventDefault();
    if (!consentConfirmed) {
      showToast("Please check explicit SOS confirmation first.", "error");
      return;
    }
    try {
      const res = await apiRequest("/api/ops/emergencies", {
        method: "POST",
        body: JSON.stringify({
          patient_name: name,
          phone,
          description: desc,
          severity,
          latitude: shareLocation ? coords.lat : null,
          longitude: shareLocation ? coords.lng : null,
          location_shared: shareLocation,
          consent_confirmed: true,
        }),
      });
      showToast(`Emergency SOS ${res.emergency.id} submitted! Staff notified.`);
      setEmergencies((prev) => [res.emergency, ...prev]);
      setDesc("");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div>
      <div className="page-banner">
        <div className="container">
          <h1>Emergency Response & Hospital Contact</h1>
          <p style={{ color: "var(--color-text-muted)" }}>
            24/7 Helpline: <strong style={{ color: "var(--color-danger)" }}>{overview.hospital.emergency_phone}</strong> • {overview.hospital.address}
          </p>
        </div>
      </div>

      <div className="container" style={{ paddingBottom: 40 }}>
        <div className="grid-2">
          <div className="card" style={{ borderColor: "rgba(220, 38, 38, 0.35)" }}>
            <div className="stat-icon red"><i className="fas fa-ambulance" /></div>
            <h3 style={{ color: "var(--color-danger)", marginBottom: 8 }}>Trigger Emergency SOS (Demo Simulation)</h3>
            <p style={{ fontSize: "0.84rem", color: "var(--color-text-muted)", marginBottom: 14 }}>
              For a real medical emergency, call local emergency services immediately. This workflow creates an emergency case and alerts hospital staff with simulated ambulance dispatch.
            </p>
            <form onSubmit={handleSos}>
              <div className="form-group">
                <label className="form-label">Patient / Caller Name</label>
                <input className="form-control" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Callback Phone</label>
                  <input className="form-control" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Urgency</label>
                  <select className="form-control" value={severity} onChange={(e) => setSeverity(e.target.value)}>
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Moderate">Moderate</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Emergency Details</label>
                <textarea className="form-control" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Describe symptoms or situation..." required />
              </div>
              <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={requestBrowserLocation}>
                  <i className="fas fa-map-marker-alt" /> {shareLocation ? "Location Attached ✓" : "Share Location (Opt-in)"}
                </button>
              </div>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.85rem", marginBottom: 14 }}>
                <input type="checkbox" checked={consentConfirmed} onChange={(e) => setConsentConfirmed(e.target.checked)} />
                I confirm this emergency request and consent to notifying authorized hospital staff.
              </label>
              <button type="submit" className="btn btn-danger" style={{ width: "100%" }}>Confirm & Send Emergency SOS</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: 12 }}>Emergency Dispatch & Tracking Map</h3>
            <EmergencyMap emergencies={emergencies} />
            {emergencies.length > 0 && (
              <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                {emergencies.slice(0, 3).map((em) => (
                  <div key={em.id} style={{ padding: 10, borderRadius: 10, background: "var(--bg-tertiary)", fontSize: "0.84rem" }}>
                    <strong>{em.id}</strong> — <span className="badge badge-high">{em.status}</span>
                    <div style={{ marginTop: 4 }}>{em.ambulance_status}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
