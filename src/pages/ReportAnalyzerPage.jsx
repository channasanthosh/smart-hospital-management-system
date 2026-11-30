import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api";
import { useApp } from "../context/AppContext";

const SAMPLE_LAB_TEXT = `Complete Blood Count & Metabolic Panel
Hemoglobin: 11.4 g/dL (Ref: 13.5 - 17.5)
WBC: 7.8 10^9/L (Ref: 4.0 - 11.0)
Platelets: 235 10^9/L (Ref: 150 - 450)
Fasting Glucose: 134 mg/dL (Ref: 70 - 99)
HbA1c: 6.4 % (Ref: 4.0 - 5.6)
Total Cholesterol: 185 mg/dL (Ref: <200)
TSH: 2.2 mIU/L (Ref: 0.4 - 4.0)`;

export default function ReportAnalyzerPage() {
  const { user, showToast } = useApp();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("Lab Blood & Metabolic Panel");
  const [rawText, setRawText] = useState(SAMPLE_LAB_TEXT);
  const [shareWithDoctor, setShareWithDoctor] = useState(true);
  const [selectedFile, setSelectedFile] = useState(null);
  const [activeReport, setActiveReport] = useState(null);

  const loadReports = async () => {
    if (!user || user.role !== "patient") return;
    setLoading(true);
    try {
      const res = await apiRequest("/api/patient/dashboard");
      const list = res.reports || [];
      setReports(list);
      if (list.length > 0 && !activeReport) {
        setActiveReport(list[0]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, [user]);

  const handleAnalyzeText = async (e) => {
    e.preventDefault();
    if (!user || user.role !== "patient") {
      showToast("Please sign in as a Patient to analyze and store reports securely.", "error");
      return;
    }
    setAnalyzing(true);
    setError("");
    try {
      const res = await apiRequest("/api/patient/reports/analyze-text", {
        method: "POST",
        body: JSON.stringify({ title, raw_text: rawText, shared_with_clinician: shareWithDoctor }),
      });
      setActiveReport(res.report);
      showToast("Lab values extracted and explained!");
      loadReports();
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;
    if (!user || user.role !== "patient") {
      showToast("Please sign in as a Patient to upload medical files.", "error");
      return;
    }
    setAnalyzing(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("title", title || selectedFile.name);
      fd.append("shared_with_clinician", String(shareWithDoctor));
      fd.append("file", selectedFile);
      const res = await apiRequest("/api/patient/reports/upload", { method: "POST", body: fd });
      setActiveReport(res.report);
      setRawText(res.report.raw_text || "");
      setSelectedFile(null);
      showToast("File uploaded, extracted, and stored in your history!");
      loadReports();
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const toggleShare = async (rep) => {
    try {
      const res = await apiRequest(`/api/patient/reports/${rep.id}/share`, {
        method: "PATCH",
        body: JSON.stringify({ shared_with_clinician: !rep.shared_with_clinician }),
      });
      setReports((prev) => prev.map((r) => (r.id === rep.id ? { ...r, shared_with_clinician: res.shared_with_clinician } : r)));
      if (activeReport?.id === rep.id) {
        setActiveReport({ ...activeReport, shared_with_clinician: res.shared_with_clinician });
      }
      showToast(res.shared_with_clinician ? "Report shared with your assigned doctor." : "Report set to private.");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div>
      <div className="page-banner">
        <div className="container">
          <span className="badge badge-completed" style={{ marginBottom: 8 }}>
            <i className="fas fa-microscope" /> Week 6 — AI Medical Report Analyzer
          </span>
          <h1>AI Medical Report Analyzer</h1>
          <p style={{ color: "var(--color-text-muted)", maxWidth: 760 }}>
            Upload a PDF, image, or lab text sheet to extract test names, values, units, and reference ranges, highlight out-of-range measurements, and get an easy-language educational summary.
          </p>
        </div>
      </div>

      <div className="container" style={{ paddingBottom: 48 }}>
        {/* Clinical Safety Banner */}
        <div className="card" style={{ marginBottom: 22, background: "var(--color-primary-soft)", borderColor: "var(--color-primary)" }}>
          <strong><i className="fas fa-shield-alt" /> Informational Safety Notice:</strong>{" "}
          This tool uses your supplied report values and reference ranges to provide plain-language explanations only. It does <strong>not</strong> diagnose conditions, replace laboratory clinical context, or substitute for a qualified doctor.
        </div>

        {(!user || user.role !== "patient") && (
          <div className="card" style={{ marginBottom: 22, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <strong>Sign in as a Patient to protect and save your reports</strong>
              <div style={{ fontSize: "0.86rem", color: "var(--color-text-muted)" }}>Demo account: mark@gmail.com / password123</div>
            </div>
            <Link to="/login/patient" className="btn btn-primary btn-sm">Patient Login</Link>
          </div>
        )}

        {error && (
          <div className="card" style={{ marginBottom: 18, borderColor: "var(--color-danger)", color: "var(--color-danger)" }}>
            {error}
          </div>
        )}

        <div className="grid-2" style={{ marginBottom: 26 }}>
          {/* Upload PDF / Image */}
          <div className="card">
            <div className="stat-icon teal"><i className="fas fa-file-upload" /></div>
            <h3 style={{ marginBottom: 8 }}>1. Upload PDF, Image, or Text File</h3>
            <p style={{ fontSize: "0.84rem", color: "var(--color-text-muted)", marginBottom: 14 }}>
              Supports `.pdf`, `.png`, `.jpg`, `.jpeg`, `.txt`, and `.csv`. Embedded PDF text is extracted automatically; image uploads display OCR confirmation text you can refine on the right.
            </p>
            <form onSubmit={handleFileUpload}>
              <div className="form-group">
                <label className="form-label">Report Title</label>
                <input className="form-control" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label">Select Report File</label>
                <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv" className="form-control" onChange={(e) => setSelectedFile(e.target.files?.[0] || null)} />
              </div>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.85rem", marginBottom: 14 }}>
                <input type="checkbox" checked={shareWithDoctor} onChange={(e) => setShareWithDoctor(e.target.checked)} />
                Allow assigned clinician to view this report in Doctor Copilot
              </label>
              <button type="submit" className="btn btn-primary" disabled={!selectedFile || analyzing} style={{ width: "100%" }}>
                {analyzing ? "Extracting & Analyzing..." : "Upload & Extract Report"}
              </button>
            </form>
          </div>

          {/* Paste / Edit Extracted Text */}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h3>2. Extracted Text & Quick Lab Analyzer</h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setRawText(SAMPLE_LAB_TEXT)}>
                Load Sample Panel
              </button>
            </div>
            <form onSubmit={handleAnalyzeText}>
              <div className="form-group">
                <label className="form-label">Lab Report Text (Editable)</label>
                <textarea className="form-control" rows={8} value={rawText} onChange={(e) => setRawText(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-secondary" disabled={analyzing} style={{ width: "100%" }}>
                {analyzing ? "Analyzing..." : "Detect Values & Explain in Easy Language"}
              </button>
            </form>
          </div>
        </div>

        {/* Active Report Analysis & History */}
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginBottom: 12 }}>Stored Patient Report History ({reports.length})</h3>
            {loading ? (
              <p style={{ color: "var(--color-text-muted)" }}>Loading stored reports...</p>
            ) : reports.length === 0 ? (
              <p style={{ color: "var(--color-text-muted)" }}>No stored reports yet. Upload or analyze a report above to save it to your medical history.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    onClick={() => setActiveReport(rep)}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      cursor: "pointer",
                      border: `1px solid ${activeReport?.id === rep.id ? "var(--color-primary)" : "var(--color-border)"}`,
                      background: activeReport?.id === rep.id ? "var(--color-primary-soft)" : "var(--bg-primary)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <strong>{rep.title}</strong>
                      <span className={`badge ${rep.shared_with_clinician ? "badge-approved" : "badge-pending"}`}>
                        {rep.shared_with_clinician ? "Shared with Doctor" : "Private"}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: 4 }}>
                      {rep.filename} • {(rep.metrics || []).length} extracted test(s)
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            {!activeReport ? (
              <div style={{ textAlign: "center", padding: 30, color: "var(--color-text-muted)" }}>
                Select or analyze a report to inspect extracted test values, abnormal flags, and plain-language explanation.
              </div>
            ) : (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                  <h3>{activeReport.title}</h3>
                  <button className={`btn btn-sm ${activeReport.shared_with_clinician ? "btn-accent" : "btn-outline"}`} onClick={() => toggleShare(activeReport)}>
                    {activeReport.shared_with_clinician ? "Shared with Clinician ✓" : "Share with Doctor"}
                  </button>
                </div>

                {activeReport.metrics?.length > 0 && (
                  <div className="table-wrap" style={{ marginBottom: 14 }}>
                    <table className="data-table">
                      <thead><tr><th>Test</th><th>Value</th><th>Ref. Range</th><th>Status</th></tr></thead>
                      <tbody>
                        {activeReport.metrics.map((m, idx) => (
                          <tr key={idx} style={m.status === "High" || m.status === "Low" ? { background: "var(--color-danger-soft)" } : undefined}>
                            <td><strong>{m.test}</strong></td>
                            <td>{m.value} {m.unit}</td>
                            <td>{m.reference_range}</td>
                            <td><span className={`badge badge-${m.status.toLowerCase()}`}>{m.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div style={{ padding: 14, borderRadius: 10, background: "var(--bg-tertiary)", fontSize: "0.88rem", whiteSpace: "pre-line" }}>
                  {activeReport.explanation}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
