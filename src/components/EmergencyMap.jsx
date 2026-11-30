import React, { useEffect, useRef } from "react";
import L from "leaflet";

export default function EmergencyMap({ emergencies = [] }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView([17.4415, 78.391], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!layerRef.current) return;
    layerRef.current.clearLayers();
    L.circleMarker([17.4415, 78.391], { color: "#0f766e", radius: 10 })
      .bindPopup("<strong>SmartCare AI Hospital</strong><br/>102 Medical Parkway")
      .addTo(layerRef.current);

    emergencies.forEach((emg) => {
      if (emg.ambulance_lat && emg.ambulance_lng) {
        L.circleMarker([emg.ambulance_lat, emg.ambulance_lng], { color: "#dc2626", radius: 8 })
          .bindPopup(`<strong>${emg.id} (SIMULATED AMBULANCE)</strong><br/>${emg.ambulance_status}`)
          .addTo(layerRef.current);
      }
      if (emg.location_shared && emg.latitude && emg.longitude) {
        L.circleMarker([emg.latitude, emg.longitude], { color: "#2563eb", radius: 8 })
          .bindPopup(`<strong>Patient SOS (${emg.patient_name})</strong><br/>${emg.description}`)
          .addTo(layerRef.current);
      }
    });
  }, [emergencies]);

  return (
    <div>
      <div className="badge badge-sim" style={{ marginBottom: 8 }}>
        <i className="fas fa-satellite-dish" /> Demo Map — Simulated Ambulance Tracking & Opt-In Location
      </div>
      <div ref={containerRef} style={{ height: 260, width: "100%", borderRadius: 10, border: "1px solid var(--color-border)" }} />
    </div>
  );
}
