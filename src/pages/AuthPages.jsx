import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../api";
import { useApp } from "../context/AppContext";

const ROLE_HINTS = {
  patient: { title: "Patient Portal Login", demo: "mark@gmail.com / password123", color: "var(--color-primary)" },
  doctor: { title: "Doctor Portal Login", demo: "sarah@smarthospital.com / password123", color: "var(--color-secondary)" },
  admin: { title: "Admin Intelligence Login", demo: "admin@smarthospital.com / admin123", color: "var(--color-accent)" },
};

export default function LoginPage() {
  const { role = "patient" } = useParams();
  const navigate = useNavigate();
  const { loginUser, showToast } = useApp();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [reg, setReg] = useState({ name: "", email: "", phone: "", password: "", age: 30, gender: "Male" });

  const info = ROLE_HINTS[role] || ROLE_HINTS.patient;

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, role }),
      });
      loginUser(res.access_token, res.user);
      showToast(`Welcome, ${res.user.name}!`);
      navigate(`/${res.user.role}`);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ ...reg, age: Number(reg.age) }),
      });
      loginUser(res.access_token, res.user);
      showToast("Account created! Welcome to SmartCare AI.");
      navigate("/patient");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="container" style={{ padding: "50px 0", maxWidth: 480 }}>
      <div className="card">
        <div style={{ display: "flex", gap: 8, marginBottom: 18, justifyContent: "center" }}>
          <Link to="/login/patient" className={`btn btn-sm ${role === "patient" ? "btn-primary" : "btn-outline"}`}>Patient</Link>
          <Link to="/login/doctor" className={`btn btn-sm ${role === "doctor" ? "btn-secondary" : "btn-outline"}`}>Doctor</Link>
          <Link to="/login/admin" className={`btn btn-sm ${role === "admin" ? "btn-accent" : "btn-outline"}`}>Admin</Link>
        </div>

        <h2 style={{ textAlign: "center", color: info.color, marginBottom: 6 }}>
          {isRegister ? "Create Patient Account" : info.title}
        </h2>
        <p style={{ textAlign: "center", fontSize: "0.84rem", color: "var(--color-text-muted)", marginBottom: 18 }}>
          Demo credentials: <strong>{info.demo}</strong>
        </p>

        {!isRegister ? (
          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label">Password</label>
              <input type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>Sign In</button>
          </form>
        ) : (
          <form onSubmit={handleRegister}>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input className="form-control" value={reg.name} onChange={(e) => setReg({ ...reg, name: e.target.value })} required />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input type="email" className="form-control" value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} required />
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input className="form-control" value={reg.phone} onChange={(e) => setReg({ ...reg, phone: e.target.value })} required />
              </div>
              <div className="form-group">
                <label className="form-label">Password</label>
                <input type="password" className="form-control" value={reg.password} onChange={(e) => setReg({ ...reg, password: e.target.value })} required />
              </div>
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Age</label>
                <input type="number" min="1" max="120" className="form-control" value={reg.age} onChange={(e) => setReg({ ...reg, age: e.target.value })} required />
              </div>
              <div className="form-group">
                <label className="form-label">Gender</label>
                <select className="form-control" value={reg.gender} onChange={(e) => setReg({ ...reg, gender: e.target.value })}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-accent" style={{ width: "100%" }}>Create Account</button>
          </form>
        )}

        {role === "patient" && (
          <div style={{ textAlign: "center", marginTop: 16, fontSize: "0.86rem" }}>
            <button className="btn btn-outline btn-sm" onClick={() => setIsRegister(!isRegister)}>
              {isRegister ? "Already have an account? Login" : "New Patient? Register Here"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
