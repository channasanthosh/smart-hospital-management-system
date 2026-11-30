import React from "react";
import { Link } from "react-router-dom";
import { useApp } from "../context/AppContext";

export default function Footer() {
  const { overview } = useApp();
  const h = overview.hospital;

  return (
    <footer className="footer">
      <div className="container grid-4">
        <div>
          <div className="logo" style={{ color: "#fff", marginBottom: 12 }}>
            <span className="logo-mark"><i className="fas fa-heartbeat" /></span>
            <span>SmartCare <span style={{ color: "var(--color-primary)" }}>AI</span></span>
          </div>
          <p className="footer-muted">
            Upgraded AI-powered Smart Hospital Platform connecting CareMind AI navigation, patient care, clinician copilot tools, and real-time operations.
          </p>
        </div>

        <div>
          <h4 style={{ color: "#fff", marginBottom: 12 }}>Navigation</h4>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }} className="footer-muted">
            <Link to="/">Home</Link>
            <Link to="/departments">Departments</Link>
            <Link to="/doctors">Doctors</Link>
            <Link to="/services">Services</Link>
            <Link to="/live-board">Live Queue Board</Link>
            <Link to="/report-analyzer">AI Report Analyzer</Link>
            <Link to="/caremind">CareMind AI Assistant</Link>
          </div>
        </div>

        <div>
          <h4 style={{ color: "#fff", marginBottom: 12 }}>Role Portals</h4>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }} className="footer-muted">
            <Link to="/login/patient">Patient Portal</Link>
            <Link to="/login/doctor">Doctor Portal</Link>
            <Link to="/login/admin">Admin Portal</Link>
            <Link to="/appointment">Book Appointment</Link>
          </div>
        </div>

        <div>
          <h4 style={{ color: "#fff", marginBottom: 12 }}>24/7 Emergency</h4>
          <div className="footer-muted" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span><i className="fas fa-phone-alt" /> {h.emergency_phone}</span>
            <span><i className="fas fa-envelope" /> {h.emergency_email}</span>
            <span><i className="fas fa-map-marker-alt" /> {h.address}</span>
          </div>
        </div>
      </div>

      <div className="container" style={{ borderTop: "1px solid #1e293b", marginTop: 28, paddingTop: 18, textAlign: "center" }}>
        <p className="footer-muted">&copy; 2026 SmartCare AI Hospital Management System. AI guidance is informational and does not replace professional medical care.</p>
      </div>
    </footer>
  );
}
