import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";

export default function HomePage() {
  const { overview, setChatOpen } = useApp();
  const { hospital, departments, doctors } = overview;
  const [quickPrompt, setQuickPrompt] = useState("");
  const navigate = useNavigate();

  const availableDoctors = doctors.filter((d) => d.availability_status === "Available").length;

  const handleQuickAsk = (e) => {
    e.preventDefault();
    if (quickPrompt.trim()) {
      navigate("/caremind", { state: { initialPrompt: quickPrompt.trim() } });
    } else {
      setChatOpen(true);
    }
  };

  return (
    <div>
      {/* Hero */}
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="badge badge-approved" style={{ marginBottom: 14 }}>
              <i className="fas fa-sparkles" /> Connected Smart Healthcare Platform
            </span>
            <h1 style={{ fontSize: "clamp(2.1rem, 4.2vw, 3.25rem)", lineHeight: 1.12, marginBottom: 16 }}>
              Intelligent Care,{" "}
              <span style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-secondary))", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                Real-Time Hospital Response
              </span>
            </h1>
            <p style={{ color: "var(--color-text-muted)", fontSize: "1.03rem", marginBottom: 22, maxWidth: 600 }}>
              Meet <strong>CareMind AI</strong> — your central healthcare navigator for verified hospital knowledge,
              symptom urgency guidance, specialist booking, lab report explanations, live clinic queues, and emergency dispatch.
            </p>

            {/* Quick CareMind Launch Bar */}
            <form onSubmit={handleQuickAsk} className="hero-ask-bar">
              <input
                placeholder="Ask CareMind AI (e.g. 'Book a cardiologist', 'Visiting hours', 'Fever 2 days')..."
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                <i className="fas fa-paper-plane" /> Ask AI
              </button>
            </form>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link to="/appointment" className="btn btn-secondary">
                <i className="fas fa-calendar-check" /> Book Appointment
              </Link>
              <Link to="/doctors" className="btn btn-outline">
                <i className="fas fa-user-md" /> Find Specialists
              </Link>
              <Link to="/contact" className="btn btn-danger">
                <i className="fas fa-ambulance" /> Emergency SOS
              </Link>
            </div>
          </div>

          {/* Right Live Command Card */}
          <div className="card" style={{ padding: 26, borderRadius: 20, boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="stat-icon teal" style={{ marginBottom: 0, width: 34, height: 34, fontSize: "0.95rem" }}>
                  <i className="fas fa-pulse" />
                </span>
                Hospital Command Status
              </h3>
              <span className="badge badge-approved"><i className="fas fa-circle" style={{ fontSize: "0.55rem" }} /> Live Sync</span>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div style={{ padding: 14, borderRadius: 12, background: "var(--bg-primary)", border: "1px solid var(--color-border)" }}>
                <div style={{ fontSize: "0.76rem", color: "var(--color-text-muted)" }}>24/7 Emergency Line</div>
                <div style={{ fontWeight: 800, color: "var(--color-danger)", marginTop: 2 }}>{hospital.emergency_phone}</div>
              </div>
              <div style={{ padding: 14, borderRadius: 12, background: "var(--bg-primary)", border: "1px solid var(--color-border)" }}>
                <div style={{ fontSize: "0.76rem", color: "var(--color-text-muted)" }}>Doctors Available Now</div>
                <div style={{ fontWeight: 800, color: "var(--color-primary)", marginTop: 2 }}>
                  {availableDoctors} / {doctors.length || 10} Active
                </div>
              </div>
              <div style={{ padding: 14, borderRadius: 12, background: "var(--bg-primary)", border: "1px solid var(--color-border)" }}>
                <div style={{ fontSize: "0.76rem", color: "var(--color-text-muted)" }}>Medical Specialties</div>
                <div style={{ fontWeight: 800, marginTop: 2 }}>{departments.length || 10} Departments</div>
              </div>
              <div style={{ padding: 14, borderRadius: 12, background: "var(--bg-primary)", border: "1px solid var(--color-border)" }}>
                <div style={{ fontSize: "0.76rem", color: "var(--color-text-muted)" }}>CareMind Languages</div>
                <div style={{ fontWeight: 800, marginTop: 2 }}>EN • తెలుగు • हिंदी</div>
              </div>
            </div>

            <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: "var(--color-primary-soft)", fontSize: "0.83rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <span><i className="fas fa-map-marker-alt" style={{ color: "var(--color-primary)" }} /> {hospital.address}</span>
              <Link to="/caremind" className="btn btn-primary btn-sm">Full AI View</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Role-Based Portals */}
      <section className="container" style={{ padding: "54px 0 20px" }}>
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: "1.75rem", marginBottom: 6 }}>Role-Based Smart Portals</h2>
          <p style={{ color: "var(--color-text-muted)" }}>
            Unified real-time workspaces for patients, clinicians, and hospital operations.
          </p>
        </div>
        <div className="grid-3">
          <div className="card card-hover" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div className="stat-icon teal"><i className="fas fa-user-injured" /></div>
              <h3 style={{ marginBottom: 8 }}>Smart Patient Portal</h3>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", marginBottom: 16 }}>
                Live queue token & wait estimates, AI lab report explanations, vital trend charts, medication reminders, and consent controls.
              </p>
            </div>
            <Link to="/login/patient" className="btn btn-primary" style={{ width: "100%" }}>Open Patient Portal</Link>
          </div>

          <div className="card card-hover" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div className="stat-icon blue"><i className="fas fa-user-md" /></div>
              <h3 style={{ marginBottom: 8 }}>Doctor AI Copilot</h3>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", marginBottom: 16 }}>
                Live availability toggle, patient queue advancement, consent-shared reports, and clinician-approved AI summary & checklist drafts.
              </p>
            </div>
            <Link to="/login/doctor" className="btn btn-secondary" style={{ width: "100%" }}>Open Doctor Portal</Link>
          </div>

          <div className="card card-hover" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div className="stat-icon green"><i className="fas fa-user-shield" /></div>
              <h3 style={{ marginBottom: 8 }}>Admin Digital Twin</h3>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", marginBottom: 16 }}>
                Live ICU/bed occupancy, emergency dispatch map, pharmacy stock alerts, IoT vitals simulator, demand charts, and audit logs.
              </p>
            </div>
            <Link to="/login/admin" className="btn btn-accent" style={{ width: "100%" }}>Open Admin Console</Link>
          </div>
        </div>
      </section>

      {/* Top Specialties */}
      <section className="container" style={{ padding: "40px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 22, flexWrap: "wrap", gap: 10 }}>
          <div>
            <h2 style={{ fontSize: "1.75rem", marginBottom: 4 }}>Medical Specialties</h2>
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.92rem" }}>Click any specialty to pre-fill symptom matching and book an appointment.</p>
          </div>
          <Link to="/departments" className="btn btn-outline btn-sm">Explore All {departments.length} Departments <i className="fas fa-arrow-right" /></Link>
        </div>
        <div className="grid-4">
          {departments.slice(0, 4).map((d) => (
            <Link key={d.id} to={`/appointment?issue=${encodeURIComponent(d.issue)}`} className="card card-hover" style={{ textAlign: "center" }}>
              <div className="stat-icon teal" style={{ margin: "0 auto 12px" }}>
                <i className={`fas ${d.icon}`} />
              </div>
              <h4>{d.name}</h4>
              <p style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", marginTop: 6 }}>{d.issue}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Bottom Emergency CTA */}
      <section className="container" style={{ marginTop: 12 }}>
        <div className="cta-banner">
          <div>
            <h2 style={{ fontSize: "1.6rem", marginBottom: 6 }}>Need Urgent Assistance or Ambulance Dispatch?</h2>
            <p style={{ opacity: 0.92 }}>Trigger a confirmed Emergency SOS alert with opt-in location sharing or call {hospital.emergency_phone} (24/7).</p>
          </div>
          <Link to="/contact" className="btn btn-outline" style={{ background: "#fff", color: "#0f172a", border: "none" }}>
            <i className="fas fa-ambulance" style={{ color: "var(--color-danger)" }} /> Open SOS & Map
          </Link>
        </div>
      </section>
    </div>
  );
}
