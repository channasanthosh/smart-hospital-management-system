import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest, clearAuth, getSavedUser, getToken, saveAuth } from "../api";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(getSavedUser);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem("smartcare_dark") === "true");
  const [overview, setOverview] = useState({
    hospital: { name: "SmartCare AI Hospital", emergency_phone: "+1-800-555-0199", emergency_email: "emergency@smarthospital.com", address: "102 Medical Parkway, Suite A, Metro City", registration_fee: "$50.00" },
    departments: [],
    services: [],
    doctors: [],
    knowledge_docs: [],
  });
  const [toast, setToast] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [liveEventTick, setLiveEventTick] = useState(0);
  const [lastWsEvent, setLastWsEvent] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    document.body.classList.toggle("dark-mode", darkMode);
    localStorage.setItem("smartcare_dark", String(darkMode));
  }, [darkMode]);

  const refreshOverview = async () => {
    try {
      const data = await apiRequest("/api/public/overview");
      setOverview(data);
    } catch {
      // backend might be starting
    }
  };

  useEffect(() => {
    refreshOverview();
    if (getToken()) {
      apiRequest("/api/auth/me")
        .then((res) => {
          setUser(res.user);
          saveAuth(getToken(), res.user);
        })
        .catch(() => {
          clearAuth();
          setUser(null);
        });
    }
  }, []);

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    let ws;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          setLastWsEvent(parsed);
          if (parsed.event !== "vitals_tick") {
            setLiveEventTick((t) => t + 1);
          }
          if (parsed.event === "doctor_status_updated") {
            refreshOverview();
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore ws errors
    }
    return () => {
      if (ws && ws.readyState < 2) ws.close();
    };
  }, []);

  const loginUser = (token, userObj) => {
    saveAuth(token, userObj);
    setUser(userObj);
  };

  const logoutUser = () => {
    clearAuth();
    setUser(null);
    showToast("Signed out successfully.");
  };

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        loginUser,
        logoutUser,
        darkMode,
        setDarkMode,
        overview,
        refreshOverview,
        toast,
        showToast,
        chatOpen,
        setChatOpen,
        liveEventTick,
        lastWsEvent,
      }}
    >
      {children}
      {toast && (
        <div className={`toast-banner ${toast.type}`}>
          <i className={`fas ${toast.type === "error" ? "fa-exclamation-circle" : "fa-check-circle"}`} />
          <span>{toast.message}</span>
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
