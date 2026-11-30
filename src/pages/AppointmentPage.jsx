import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { apiRequest } from "../api";
import { useApp } from "../context/AppContext";

const SLOTS = ["09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "02:00 PM", "02:30 PM", "03:00 PM", "03:30 PM", "04:00 PM", "04:30 PM"];

export default function AppointmentPage() {
  const { overview, user, showToast } = useApp();
  const [params] = useSearchParams();
  const today = new Date().toISOString().split("T")[0];

  const [form, setForm] = useState({
    patient_name: user?.name || "",
    phone: user?.phone || "",
    age: user?.age || "",
    gender: user?.gender || "",
    health_issue: "",
    department_id: "",
    doctor_id: "",
    date: today,
    time: "10:30 AM",
  });
  const [receipt, setReceipt] = useState(null);

  useEffect(() => {
    if (user && user.role === "patient") {
      setForm((f) => ({
        ...f,
        patient_name: f.patient_name || user.name || "",
        phone: f.phone || user.phone || "",
        age: f.age || user.age || "",
        gender: f.gender || user.gender || "",
      }));
    }
  }, [user]);

  useEffect(() => {
    const issueParam = params.get("issue");
    const docParam = params.get("docId");
    if (issueParam && overview.departments.length) {
      const dept = overview.departments.find((d) => d.issue === issueParam) || overview.departments[0];
      const doc = overview.doctors.find((d) => d.dept_id === dept.id);
      setForm((f) => ({ ...f, health_issue: dept.issue, department_id: dept.id, doctor_id: doc?.id || "" }));
    } else if (docParam && overview.doctors.length) {
      const doc = overview.doctors.find((d) => d.id === docParam);
      if (doc) {
        const dept = overview.departments.find((d) => d.id === doc.dept_id);
        setForm((f) => ({ ...f, health_issue: dept?.issue || "", department_id: doc.dept_id, doctor_id: doc.id }));
      }
    }
  }, [params, overview]);

  const handleIssueChange = (issueVal) => {
    const dept = overview.departments.find((d) => d.issue === issueVal) || overview.departments[0];
    const doc = overview.doctors.find((d) => d.dept_id === dept?.id);
    setForm((f) => ({
      ...f,
      health_issue: issueVal,
      department_id: dept?.id || "",
      doctor_id: doc?.id || "",
    }));
  };

  const deptDoctors = overview.doctors.filter((d) => !form.department_id || d.dept_id === form.department_id);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest("/api/appointments", {
        method: "POST",
        body: JSON.stringify({ ...form, age: Number(form.age) }),
      });
      setReceipt(res.appointment);
      showToast("Appointment scheduled! Receipt & token generated.");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const downloadReceipt = () => {
    if (!receipt) return;
    const text = `SMARTCARE AI HOSPITAL\nReceipt ID: ${receipt.id}\nPatient: ${receipt.patient_name}\nDepartment: ${receipt.department_name}\nDoctor: ${receipt.doctor_name}\nSchedule: ${receipt.date} @ ${receipt.time}\nToken: #${receipt.token_number}\nStatus: ${receipt.status}\nFee: ${overview.hospital.registration_fee}`;
    const blob = new Blob([text], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Receipt_${receipt.id}.txt`;
    a.click();
  };

  return (
    <div className="container" style={{ padding: "40px 0", maxWidth: 760 }}>
      <div className="card">
        <h2 style={{ marginBottom: 6 }}><i className="far fa-calendar-check" style={{ color: "var(--color-primary)" }} /> Intelligent Appointment Booking</h2>
        <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", marginBottom: 20 }}>
          Select symptoms to match a department and specialist, or use CareMind AI for conversational booking.
        </p>
        <form onSubmit={handleSubmit}>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Patient Name</label>
              <input className="form-control" value={form.patient_name} onChange={(e) => setForm({ ...form, patient_name: e.target.value })} required />
            </div>
            <div className="form-group">
              <label className="form-label">Phone</label>
              <input className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
            </div>
          </div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Age</label>
              <input type="number" min="1" max="120" className="form-control" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} required />
            </div>
            <div className="form-group">
              <label className="form-label">Gender</label>
              <select className="form-control" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} required>
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Health Problem / Symptoms</label>
            <select className="form-control" value={form.health_issue} onChange={(e) => handleIssueChange(e.target.value)} required>
              <option value="">-- Select symptoms to match department --</option>
              {overview.departments.map((d) => (
                <option key={d.id} value={d.issue}>{d.issue} ({d.name})</option>
              ))}
            </select>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Department</label>
              <select className="form-control" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} required>
                <option value="">Choose department</option>
                {overview.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Specialist</label>
              <select className="form-control" value={form.doctor_id} onChange={(e) => setForm({ ...form, doctor_id: e.target.value })} required>
                <option value="">Choose specialist</option>
                {deptDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>{doc.name} ({doc.availability_status})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Date</label>
              <input type="date" min={today} className="form-control" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </div>
            <div className="form-group">
              <label className="form-label">Time Slot</label>
              <select className="form-control" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required>
                {SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%", marginTop: 8 }}>Confirm & Book Appointment</button>
        </form>
      </div>

      {receipt && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3 style={{ color: "var(--color-accent)", marginBottom: 12 }}><i className="fas fa-check-circle" /> Appointment Confirmed</h3>
            <div style={{ border: "2px dashed var(--color-border)", padding: 18, borderRadius: 10, fontFamily: "monospace", lineHeight: 1.8 }}>
              <div><strong>Receipt ID:</strong> {receipt.id}</div>
              <div><strong>Patient:</strong> {receipt.patient_name} ({receipt.age}/{receipt.gender})</div>
              <div><strong>Department:</strong> {receipt.department_name}</div>
              <div><strong>Doctor:</strong> {receipt.doctor_name}</div>
              <div><strong>Schedule:</strong> {receipt.date} @ {receipt.time}</div>
              <div><strong>Queue Token:</strong> #{receipt.token_number}</div>
              <div><strong>Status:</strong> {receipt.status}</div>
              <div><strong>Registration Fee:</strong> {overview.hospital.registration_fee}</div>
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
              <button className="btn btn-outline" onClick={downloadReceipt}>Download Receipt</button>
              <button className="btn btn-primary" onClick={() => setReceipt(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
