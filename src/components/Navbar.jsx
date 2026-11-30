import React from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";

export default function Navbar() {
  const { user, logoutUser, darkMode, setDarkMode, setChatOpen } = useApp();
  const navigate = useNavigate();

  const portalPath = user ? `/${user.role}` : "/login/patient";

  return (
    <nav className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="logo">
          <span className="logo-mark"><i className="fas fa-heartbeat" /></span>
          <span>
            SmartCare <span style={{ color: "var(--color-primary)" }}>AI</span>
          </span>
        </Link>

        <ul className="nav-links">
          <li><NavLink to="/" end>Home</NavLink></li>
          <li><NavLink to="/departments">Departments</NavLink></li>
          <li><NavLink to="/doctors">Doctors</NavLink></li>
          <li><NavLink to="/appointment">Book Slot</NavLink></li>
          <li><NavLink to="/live-board">Live Board</NavLink></li>
          <li><NavLink to="/report-analyzer">Report AI</NavLink></li>
          <li><NavLink to="/caremind">CareMind AI</NavLink></li>
          <li><NavLink to="/contact">SOS & Map</NavLink></li>
        </ul>

        <div className="nav-actions">
          <button className="icon-btn" onClick={() => setDarkMode(!darkMode)} title="Toggle Dark Mode" aria-label="Toggle Dark Mode">
            <i className={`fas ${darkMode ? "fa-sun" : "fa-moon"}`} />
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => setChatOpen(true)}>
            <i className="fas fa-robot" /> CareMind AI
          </button>
          {user ? (
            <>
              <Link to={portalPath} className="btn btn-primary btn-sm">
                <i className="fas fa-columns" /> {user.role.toUpperCase()}
              </Link>
              <button
                className="btn btn-outline btn-sm"
                onClick={() => {
                  logoutUser();
                  navigate("/");
                }}
              >
                Logout
              </button>
            </>
          ) : (
            <Link to="/login/patient" className="btn btn-outline btn-sm">
              <i className="fas fa-sign-in-alt" /> Login
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
