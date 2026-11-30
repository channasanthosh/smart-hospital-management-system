import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest, getToken, streamCareMindChat } from "../api";
import { useApp } from "../context/AppContext";

const SUGGESTED_PROMPTS = [
  "Help me find the right doctor.",
  "I want to book an appointment.",
  "Explain my lab report.",
  "How can I request emergency assistance?",
  "Find my upcoming appointments.",
  "Help me understand my medicines.",
];

export function CareMindPanel({ fullPage = false, initialPrompt = "" }) {
  const { user, showToast, setChatOpen } = useApp();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [language, setLanguage] = useState("en");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceAssistantOn, setVoiceAssistantOn] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [selectedSlotByDoc, setSelectedSlotByDoc] = useState({});
  const sentInitialRef = useRef(false);
  const fileInputRef = useRef(null);
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      sender: "assistant",
      content:
        "Hello! I am CareMind AI, your SmartCare healthcare navigator & voice assistant. Ask me to find a specialist, book an appointment, check upcoming visits, explain a lab report, review your medicines, or trigger emergency assistance.",
      actions: [],
      citations: [],
      mode: "local_grounded_rag",
    },
  ]);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (user) {
      apiRequest("/api/chat/sessions")
        .then((res) => setSessions(res.sessions || []))
        .catch(() => {});
    } else {
      setSessions([]);
    }
  }, [user]);

  const speakText = (text) => {
    if (!window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = language === "te" ? "te-IN" : language === "hi" ? "hi-IN" : "en-US";
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const stopSpeaking = () => {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    setSpeaking(false);
  };

  const startNewChat = () => {
    stopSpeaking();
    setSessionId(null);
    setMessages([
      {
        id: "welcome-" + Date.now(),
        sender: "assistant",
        content: "Started a new CareMind AI conversation. How can I assist your healthcare today?",
        actions: [],
        citations: [],
        mode: "local_grounded_rag",
      },
    ]);
  };

  const loadSession = async (sid) => {
    try {
      const res = await apiRequest(`/api/chat/sessions/${sid}/messages`);
      setSessionId(sid);
      setMessages(res.messages || []);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const sendMessage = async (textOverride = null, confirmAction = null) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;
    if (!textOverride) setInput("");

    const userBubble = { id: "u-" + Date.now(), sender: "user", content: text };
    const assistantId = "a-" + Date.now();
    setMessages((prev) => [
      ...prev,
      userBubble,
      { id: assistantId, sender: "assistant", content: "", actions: [], citations: [], streaming: true },
    ]);
    setLoading(true);

    try {
      await streamCareMindChat(
        { session_id: sessionId, message: text, language, confirm_action: confirmAction },
        (tokenText) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + tokenText } : m))
          );
        },
        (doneData) => {
          setSessionId(doneData.session_id);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: doneData.reply,
                    actions: doneData.actions || [],
                    citations: doneData.citations || [],
                    mode: doneData.mode,
                    streaming: false,
                  }
                : m
            )
          );
          if (voiceAssistantOn) {
            speakText(doneData.reply);
          }
          if (user) {
            apiRequest("/api/chat/sessions").then((r) => setSessions(r.sessions || [])).catch(() => {});
          }
        }
      );
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: `Error: ${err.message}`, streaming: false } : m))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && !sentInitialRef.current) {
      sentInitialRef.current = true;
      sendMessage(initialPrompt);
    }
  }, [initialPrompt]);

  const startVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("Voice input requires a Web Speech API browser (Chrome/Edge).", "error");
      return;
    }
    stopSpeaking();
    const rec = new SpeechRec();
    rec.lang = language === "te" ? "te-IN" : language === "hi" ? "hi-IN" : "en-US";
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      showToast("Could not capture voice audio. Check microphone permissions.", "error");
    };
    rec.onresult = (evt) => {
      const transcript = evt.results[0][0].transcript;
      if (voiceAssistantOn) {
        sendMessage(transcript);
      } else {
        setInput(transcript);
      }
    };
    rec.start();
  };

  const handleFileUploadInChat = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || loading) return;

    const userBubble = { id: "u-" + Date.now(), sender: "user", content: `Uploaded medical report: ${file.name}` };
    const assistantId = "a-" + Date.now();
    setMessages((prev) => [
      ...prev,
      userBubble,
      { id: assistantId, sender: "assistant", content: "", actions: [], citations: [], streaming: true },
    ]);
    setLoading(true);

    try {
      const fd = new FormData();
      if (sessionId) fd.append("session_id", sessionId);
      fd.append("language", language);
      fd.append("file", file);
      const token = getToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const resp = await fetch("/api/chat/upload-report", { method: "POST", headers, body: fd });
      if (!resp.ok) throw new Error(`Upload failed (${resp.status})`);
      const data = await resp.json();
      setSessionId(data.session_id);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: data.reply,
                actions: data.actions || [],
                citations: [{ title: "AI Medical Report Analyzer (Informational Only)" }],
                mode: "local_grounded_rag",
                streaming: false,
              }
            : m
        )
      );
      if (voiceAssistantOn) speakText(data.reply);
      if (user) {
        apiRequest("/api/chat/sessions").then((r) => setSessions(r.sessions || [])).catch(() => {});
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: `Upload error: ${err.message}`, streaming: false } : m))
      );
    } finally {
      setLoading(false);
    }
  };

  const triggerEmergencyFromChat = async () => {
    try {
      const res = await apiRequest("/api/ops/emergencies", {
        method: "POST",
        body: JSON.stringify({
          patient_name: user?.name || "Walk-in / Chat User",
          phone: user?.phone || "555-0199",
          description: "Triggered via CareMind AI Urgent Symptom Escalation",
          severity: "Critical",
          location_shared: false,
          consent_confirmed: true,
        }),
      });
      showToast(`Emergency Case ${res.emergency.id} alerted staff!`, "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const renderActionCards = (actions) =>
    (actions || []).map((act, idx) => {
      if ((act.type === "find_doctor" || act.type === "book_appointment" || act.type === "summarize_symptoms") && act.doctors) {
        return (
          <div key={idx} style={{ marginTop: 10, padding: 10, borderRadius: 10, background: "var(--bg-tertiary)" }}>
            {act.summary && (
              <div style={{ marginBottom: 10, padding: 8, borderLeft: "3px solid var(--color-warning)", background: "var(--bg-secondary)", borderRadius: 6, fontSize: "0.82rem" }}>
                <strong>Urgency: {act.summary.urgency_guidance}</strong> — Suggested: {act.summary.suggested_department}
                <div style={{ color: "var(--color-text-muted)", marginTop: 4 }}>{act.summary.warning_signs_to_watch}</div>
              </div>
            )}
            <div style={{ fontWeight: 700, fontSize: "0.82rem", marginBottom: 6 }}>
              {act.department ? `Specialists — ${act.department}` : "Available Specialists"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {act.doctors.map((doc) => {
                const chosenSlot = selectedSlotByDoc[doc.id] || doc.available_slots?.[0] || "10:30 AM";
                return (
                  <div key={doc.id} style={{ background: "var(--bg-secondary)", padding: 10, borderRadius: 8, border: "1px solid var(--color-border)", fontSize: "0.82rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong>{doc.name}</strong>
                      <span className={`badge badge-${doc.availability_status === "Available" ? "available" : "consulting"}`}>
                        {doc.availability_status}
                      </span>
                    </div>
                    <div style={{ color: "var(--color-text-muted)" }}>{doc.speciality} • Room {doc.room} • {doc.timing}</div>
                    <div style={{ display: "flex", gap: 6, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <select
                        className="form-control"
                        style={{ width: "auto", padding: "4px 8px", fontSize: "0.8rem" }}
                        value={chosenSlot}
                        onChange={(e) => setSelectedSlotByDoc((p) => ({ ...p, [doc.id]: e.target.value }))}
                      >
                        {(doc.available_slots || ["09:00 AM", "10:30 AM", "03:00 PM"]).map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          sendMessage(`Confirm booking with ${doc.name} at ${chosenSlot}`, {
                            type: "book_appointment",
                            payload: { doctor_id: doc.id, time: chosenSlot, health_issue: doc.department_name },
                          })
                        }
                      >
                        Confirm Slot
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      if (act.type === "explain_report" && act.reports?.length > 0) {
        const rep = act.reports[0];
        return (
          <div key={idx} style={{ marginTop: 10, padding: 10, borderRadius: 10, background: "var(--bg-tertiary)", fontSize: "0.8rem" }}>
            <strong>{rep.title}</strong>
            {rep.metrics?.length > 0 && (
              <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                {rep.metrics.map((m, mi) => (
                  <div key={mi} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 6px", background: "var(--bg-secondary)", borderRadius: 6 }}>
                    <span>{m.test}: <strong>{m.value} {m.unit}</strong> (Ref: {m.reference_range})</span>
                    <span className={`badge badge-${m.status.toLowerCase()}`}>{m.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      if (act.type === "understand_medicines") {
        return (
          <div key={idx} style={{ marginTop: 10, padding: 10, borderRadius: 10, background: "var(--bg-tertiary)", fontSize: "0.8rem" }}>
            <strong>Medication & Reminder Summary</strong>
            {(act.prescriptions || []).map((p, i) => (
              <div key={i} style={{ marginTop: 6, padding: 6, background: "var(--bg-secondary)", borderRadius: 6 }}>
                <strong>{p.source}:</strong> {p.prescription}
              </div>
            ))}
            {(act.reminders || []).map((r, i) => (
              <div key={i} style={{ marginTop: 4, padding: 6, background: "var(--bg-secondary)", borderRadius: 6 }}>
                {r.title} @ {r.schedule_time} — <span className="badge badge-pending">{r.status}</span>
              </div>
            ))}
          </div>
        );
      }

      if (act.type === "create_reminder" && act.draft) {
        return (
          <div key={idx} style={{ marginTop: 10, padding: 10, borderRadius: 10, background: "var(--bg-tertiary)", fontSize: "0.83rem" }}>
            <div><strong>Reminder Draft:</strong> {act.draft.title} ({act.draft.schedule_time})</div>
            <button
              className="btn btn-accent btn-sm"
              style={{ marginTop: 8 }}
              onClick={() =>
                sendMessage(`Confirm reminder: ${act.draft.title}`, {
                  type: "create_reminder",
                  payload: act.draft,
                })
              }
            >
              Confirm & Save Reminder
            </button>
          </div>
        );
      }

      if (act.type === "emergency_request") {
        return (
          <div key={idx} style={{ marginTop: 10, padding: 10, borderRadius: 10, background: "#fee2e2", color: "#991b1b", fontSize: "0.83rem" }}>
            <strong>Emergency Confirmation Required</strong>
            <div>Helpline: {act.helpline}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <button className="btn btn-danger btn-sm" onClick={triggerEmergencyFromChat}>
                <i className="fas fa-ambulance" /> Confirm SOS Alert
              </button>
              <button className="btn btn-outline btn-sm" onClick={() => { setChatOpen(false); navigate("/contact"); }}>
                Open SOS & Map Page
              </button>
            </div>
          </div>
        );
      }

      if (act.type === "check_appointment" && act.appointments) {
        return (
          <div key={idx} style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            {act.appointments.slice(0, 4).map((a) => (
              <div key={a.id} style={{ padding: 8, borderRadius: 8, background: "var(--bg-tertiary)", fontSize: "0.8rem" }}>
                <strong>{a.id}</strong> — {a.doctor_name} ({a.department_name})<br />
                {a.date} @ {a.time} • Status: <strong>{a.status}</strong> {a.token_number ? `• Token #${a.token_number}` : ""}
              </div>
            ))}
          </div>
        );
      }

      if (act.type === "auth_required") {
        return (
          <button key={idx} className="btn btn-primary btn-sm" style={{ marginTop: 8 }} onClick={() => { setChatOpen(false); navigate("/login/patient"); }}>
            Sign In to Patient Portal
          </button>
        );
      }

      return null;
    });

  return (
    <div className="caremind-shell">
      {/* Left History Sidebar on Full Page */}
      {fullPage && (
        <aside className="caremind-history-pane">
          <button className="btn btn-primary btn-sm" onClick={startNewChat} style={{ width: "100%" }}>
            <i className="fas fa-plus" /> New Chat
          </button>
          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--color-text-muted)", marginTop: 8, textTransform: "uppercase" }}>
            Chat History
          </div>
          {!user && (
            <p style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
              Sign in to save & revisit your CareMind chat sessions.
            </p>
          )}
          {user && sessions.length === 0 && (
            <p style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>No saved sessions yet.</p>
          )}
          {sessions.map((s) => (
            <button
              key={s.id}
              className={`dash-tab ${s.id === sessionId ? "active" : ""}`}
              style={{ padding: "8px 10px", fontSize: "0.82rem" }}
              onClick={() => loadSession(s.id)}
            >
              <i className="far fa-comment-dots" />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title}</span>
            </button>
          ))}
        </aside>
      )}

      {/* Main Chat Column */}
      <div style={{ display: "flex", flexDirection: "column", flex: 1, height: "100%", minWidth: 0 }}>
        {/* Header */}
        <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--color-border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, background: "var(--bg-secondary)", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontWeight: 800, color: "var(--color-primary)", display: "flex", alignItems: "center", gap: 8 }}>
              <i className="fas fa-robot" /> CareMind AI
              <span className="badge badge-completed">Voice & RAG</span>
            </div>
            <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>
              Context-Aware Navigator • Non-Diagnostic Safety Mode
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className={`btn btn-sm ${voiceAssistantOn ? "btn-accent" : "btn-outline"}`}
              onClick={() => {
                const next = !voiceAssistantOn;
                setVoiceAssistantOn(next);
                if (!next) stopSpeaking();
                showToast(next ? "Voice Assistant Auto-Speak ON" : "Voice Assistant Auto-Speak OFF");
              }}
              title="Toggle Voice Assistant Auto-Speak"
            >
              <i className={`fas ${voiceAssistantOn ? "fa-volume-up" : "fa-volume-mute"}`} />
              {voiceAssistantOn ? "Voice ON" : "Voice"}
            </button>
            {speaking && (
              <button type="button" className="btn btn-danger btn-sm" onClick={stopSpeaking}>
                <i className="fas fa-stop" /> Stop
              </button>
            )}
            <select
              className="form-control"
              style={{ padding: "4px 8px", fontSize: "0.78rem", width: "auto" }}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              aria-label="Language"
            >
              <option value="en">EN</option>
              <option value="te">తెలుగు</option>
              <option value="hi">हिंदी</option>
            </select>
            <button className="btn btn-outline btn-sm" onClick={startNewChat} title="New Chat">
              <i className="fas fa-plus" />
            </button>
            {!fullPage && (
              <button className="icon-btn" onClick={() => setChatOpen(false)} aria-label="Close Chat">
                <i className="fas fa-times" />
              </button>
            )}
          </div>
        </div>

        {/* Messages */}
        <div className="chat-messages">
          {messages.map((m) => (
            <div key={m.id} className={`chat-bubble ${m.sender}`}>
              {m.sender === "assistant" && m.streaming && !m.content ? (
                <div className="typing-dots" aria-label="CareMind is typing">
                  <span /><span /><span />
                </div>
              ) : (
                <div>{m.content}</div>
              )}
              {m.sender === "assistant" && m.streaming && m.content && (
                <div className="typing-dots" style={{ marginTop: 4 }}><span /><span /><span /></div>
              )}
              {m.sender === "assistant" && !m.streaming && (
                <>
                  {renderActionCards(m.actions)}
                  {m.citations && m.citations.length > 0 && (
                    <div style={{ marginTop: 8, fontSize: "0.72rem", color: "var(--color-text-muted)" }}>
                      Sources: {m.citations.map((c) => c.title).join(" • ")}
                    </div>
                  )}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                    <span style={{ fontSize: "0.7rem", color: "var(--color-text-muted)" }}>
                      Mode: {m.mode === "local_grounded_rag" ? "Grounded Hospital RAG" : m.mode}
                    </span>
                    <button
                      className="btn btn-outline btn-sm"
                      style={{ padding: "2px 7px", fontSize: "0.72rem" }}
                      onClick={() => speakText(m.content)}
                      title="Read aloud"
                    >
                      <i className="fas fa-volume-up" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {/* Listening Indicator */}
        {listening && (
          <div style={{ padding: "6px 14px", background: "var(--color-danger-soft)", color: "var(--color-danger)", fontSize: "0.8rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
            <i className="fas fa-microphone-alt" /> Voice Assistant listening ({language.toUpperCase()})... Speak your request now.
          </div>
        )}

        {/* Suggested Prompts */}
        <div style={{ padding: "8px 12px", borderTop: "1px solid var(--color-border)", display: "flex", gap: 6, overflowX: "auto", background: "var(--bg-secondary)" }}>
          {SUGGESTED_PROMPTS.map((p) => (
            <button
              key={p}
              className="btn btn-outline btn-sm"
              style={{ whiteSpace: "nowrap", fontSize: "0.74rem", padding: "4px 10px" }}
              onClick={() => sendMessage(p)}
            >
              {p}
            </button>
          ))}
        </div>

        {/* Input + File Upload + Voice */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          style={{ padding: 12, borderTop: "1px solid var(--color-border)", display: "flex", gap: 8, background: "var(--bg-secondary)", alignItems: "center" }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv"
            style={{ display: "none" }}
            onChange={handleFileUploadInChat}
          />
          <button
            type="button"
            className="icon-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Upload Lab Report (PDF/Image/TXT)"
            aria-label="Upload Report"
          >
            <i className="fas fa-paperclip" />
          </button>
          <button
            type="button"
            className={`icon-btn ${listening ? "voice-pulse" : ""}`}
            onClick={startVoiceInput}
            title="Voice Assistant Microphone"
            aria-label="Voice Input"
          >
            <i className="fas fa-microphone" />
          </button>
          <input
            className="form-control"
            placeholder="Ask CareMind AI or upload a lab report..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <i className="fas fa-paper-plane" />
          </button>
        </form>
      </div>
    </div>
  );
}

export default function CareMindWidget() {
  const { chatOpen, setChatOpen } = useApp();

  return (
    <>
      {chatOpen && (
        <div className="caremind-drawer">
          <CareMindPanel />
        </div>
      )}
      <button className="caremind-fab" onClick={() => setChatOpen(!chatOpen)}>
        <i className="fas fa-comment-medical" />
        <span>{chatOpen ? "Close CareMind" : "CareMind AI & Voice"}</span>
      </button>
    </>
  );
}
