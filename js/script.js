/**
 * Smart Hospital Management System
 * Core JavaScript Database & Application Controller
 */

// --- 1. MOCK DATABASE INITIALIZATION ---

const DEFAULT_DEPARTMENTS = [
  { id: "dept-1", name: "Cardiology", description: "Specialized care for heart and vascular disorders.", issue: "heart problems", icon: "fa-heartbeat" },
  { id: "dept-2", name: "Neurology", description: "Diagnosis and treatment of brain, spine, and nerve conditions.", issue: "brain and nerve issues", icon: "fa-brain" },
  { id: "dept-3", name: "Orthopedics", description: "Care for bone, joint, ligament, tendon, and muscle ailments.", issue: "bone and joint problems", icon: "fa-bone" },
  { id: "dept-4", name: "Dermatology", description: "Expert medical and aesthetic care for skin, hair, and nails.", issue: "skin problems", icon: "fa-allergies" },
  { id: "dept-5", name: "Pediatrics", description: "Comprehensive healthcare for infants, children, and adolescents.", issue: "children health", icon: "fa-baby" },
  { id: "dept-6", name: "Gynecology", description: "Compassionate women's health, obstetric, and reproductive services.", issue: "women health", icon: "fa-venus" },
  { id: "dept-7", name: "ENT", description: "Expert treatment for Ear, Nose, Throat, and head/neck issues.", issue: "ear, nose, throat", icon: "fa-deaf" },
  { id: "dept-8", name: "Ophthalmology", description: "Advanced eye care, exams, vision correction, and surgeries.", issue: "eye problems", icon: "fa-eye" },
  { id: "dept-9", name: "Dentistry", description: "Full-range preventative, restorative, and cosmetic dental services.", issue: "dental problems", icon: "fa-tooth" },
  { id: "dept-10", name: "General Medicine", description: "Primary care for colds, flu, infections, and chronic diseases.", issue: "fever, cold, common illness", icon: "fa-stethoscope" }
];

const DEFAULT_DOCTORS = [
  { id: "doc-1", name: "Dr. Sarah Jenkins", email: "sarah@smarthospital.com", password: "password123", deptId: "dept-1", speciality: "Senior Cardiologist", room: "301-A", rating: 4.9, timing: "09:00 AM - 01:00 PM" },
  { id: "doc-2", name: "Dr. Robert Chen", email: "robert@smarthospital.com", password: "password123", deptId: "dept-2", speciality: "Neurosurgeon", room: "402-B", rating: 4.8, timing: "10:00 AM - 03:00 PM" },
  { id: "doc-3", name: "Dr. Elena Rostova", email: "elena@smarthospital.com", password: "password123", deptId: "dept-3", speciality: "Orthopedic Surgeon", room: "205-A", rating: 4.7, timing: "08:30 AM - 12:30 PM" },
  { id: "doc-4", name: "Dr. Marcus Vance", email: "marcus@smarthospital.com", password: "password123", deptId: "dept-4", speciality: "Consultant Dermatologist", room: "112-C", rating: 4.9, timing: "02:00 PM - 06:00 PM" },
  { id: "doc-5", name: "Dr. Priya Patel", email: "priya@smarthospital.com", password: "password123", deptId: "dept-5", speciality: "Consultant Pediatrician", room: "210-B", rating: 4.8, timing: "09:00 AM - 02:00 PM" },
  { id: "doc-6", name: "Dr. Amina Yusuf", email: "amina@smarthospital.com", password: "password123", deptId: "dept-6", speciality: "OB-GYN Specialist", room: "108-A", rating: 4.9, timing: "11:00 AM - 04:00 PM" },
  { id: "doc-7", name: "Dr. David Kovic", email: "david@smarthospital.com", password: "password123", deptId: "dept-7", speciality: "ENT Consultant", room: "314-B", rating: 4.6, timing: "01:00 PM - 05:00 PM" },
  { id: "doc-8", name: "Dr. Lisa Wong", email: "lisa@smarthospital.com", password: "password123", deptId: "dept-8", speciality: "Refractive Eye Specialist", room: "220-C", rating: 4.8, timing: "10:00 AM - 02:00 PM" },
  { id: "doc-9", name: "Dr. Thomas Miller", email: "thomas@smarthospital.com", password: "password123", deptId: "dept-9", speciality: "Orthodontist", room: "101-A", rating: 4.7, timing: "09:00 AM - 05:00 PM" },
  { id: "doc-10", name: "Dr. John Doe", email: "john@smarthospital.com", password: "password123", deptId: "dept-10", speciality: "General Practitioner", room: "201-B", rating: 4.9, timing: "08:00 AM - 08:00 PM" }
];

const DEFAULT_SERVICES = [
  { id: "srv-1", name: "24/7 Emergency Care", description: "Trauma treatments, critical response, and ambulance service.", cost: "$250" },
  { id: "srv-2", name: "Cardiovascular Care", description: "Advanced heart screenings, diagnostics, and surgeries.", cost: "$150" },
  { id: "srv-3", name: "Neurological Testing", description: "Comprehensive brain, nerve, and spine assessments.", cost: "$200" },
  { id: "srv-4", name: "Pediatric Wellness Checks", description: "Routine health checkups, immunizations, and growth monitoring.", cost: "$80" },
  { id: "srv-5", name: "Diagnostics & Imaging", description: "High-resolution MRI, CT scan, X-Ray, and lab tests.", cost: "$120" },
  { id: "srv-6", name: "Dental Procedures", description: "Root canal treatments, extractions, braces, and whitening.", cost: "$90" }
];

const DEFAULT_ADMIN = {
  email: "admin@smarthospital.com",
  password: "admin123",
  name: "Administrator Team"
};

const DEFAULT_PATIENTS = [
  { id: "pat-1", name: "Mark Harrison", email: "mark@gmail.com", password: "password123", phone: "555-0144", age: 34, gender: "Male", medicalHistory: ["Mild Asthma", "Penicillin Allergy"] },
  { id: "pat-2", name: "Jane Smith", email: "jane@gmail.com", password: "password123", phone: "555-0182", age: 29, gender: "Female", medicalHistory: ["No history"] }
];

const DEFAULT_APPOINTMENTS = [
  {
    id: "apt-101",
    patientId: "pat-1",
    patientName: "Mark Harrison",
    age: 34,
    gender: "Male",
    phone: "555-0144",
    healthIssue: "heart problems",
    departmentId: "dept-1",
    departmentName: "Cardiology",
    doctorId: "doc-1",
    doctorName: "Dr. Sarah Jenkins",
    date: "2026-07-10",
    time: "10:30 AM",
    status: "Approved",
    diagnosis: "Slight tachycardia under exertion",
    prescription: "Atenolol 25mg once daily. Avoid excessive caffeine."
  },
  {
    id: "apt-102",
    patientId: "pat-2",
    patientName: "Jane Smith",
    age: 29,
    gender: "Female",
    phone: "555-0182",
    healthIssue: "skin problems",
    departmentId: "dept-4",
    departmentName: "Dermatology",
    doctorId: "doc-4",
    doctorName: "Dr. Marcus Vance",
    date: "2026-07-11",
    time: "03:00 PM",
    status: "Pending",
    diagnosis: "",
    prescription: ""
  }
];

// Initialize all LocalStorage collections
function initDatabase() {
  if (!localStorage.getItem("hms_departments")) {
    localStorage.setItem("hms_departments", JSON.stringify(DEFAULT_DEPARTMENTS));
  }
  if (!localStorage.getItem("hms_doctors")) {
    localStorage.setItem("hms_doctors", JSON.stringify(DEFAULT_DOCTORS));
  }
  if (!localStorage.getItem("hms_services")) {
    localStorage.setItem("hms_services", JSON.stringify(DEFAULT_SERVICES));
  }
  if (!localStorage.getItem("hms_patients")) {
    localStorage.setItem("hms_patients", JSON.stringify(DEFAULT_PATIENTS));
  }
  if (!localStorage.getItem("hms_appointments")) {
    localStorage.setItem("hms_appointments", JSON.stringify(DEFAULT_APPOINTMENTS));
  }
  if (!localStorage.getItem("hms_emergency_contacts")) {
    localStorage.setItem("hms_emergency_contacts", JSON.stringify({ phone: "+1-800-555-0199", email: "emergency@smarthospital.com" }));
  }
}

// Call on startup
initDatabase();

// --- 2. DB HELPER ACCESSORS ---

const db = {
  // Read
  getDepartments: () => JSON.parse(localStorage.getItem("hms_departments")),
  getDoctors: () => JSON.parse(localStorage.getItem("hms_doctors")),
  getServices: () => JSON.parse(localStorage.getItem("hms_services")),
  getPatients: () => JSON.parse(localStorage.getItem("hms_patients")),
  getAppointments: () => JSON.parse(localStorage.getItem("hms_appointments")),
  getEmergencyContacts: () => JSON.parse(localStorage.getItem("hms_emergency_contacts")),

  // Write
  saveDepartments: (data) => localStorage.setItem("hms_departments", JSON.stringify(data)),
  saveDoctors: (data) => localStorage.setItem("hms_doctors", JSON.stringify(data)),
  saveServices: (data) => localStorage.setItem("hms_services", JSON.stringify(data)),
  savePatients: (data) => localStorage.setItem("hms_patients", JSON.stringify(data)),
  saveAppointments: (data) => localStorage.setItem("hms_appointments", JSON.stringify(data)),
  saveEmergencyContacts: (data) => localStorage.setItem("hms_emergency_contacts", JSON.stringify(data)),

  // Authentication Helpers
  getLoggedInUser: () => JSON.parse(localStorage.getItem("hms_session")),
  setLoggedInUser: (user, role) => localStorage.setItem("hms_session", JSON.stringify({ user, role })),
  clearLoggedInUser: () => localStorage.removeItem("hms_session")
};

// --- 3. CORE GLOBAL BEHAVIORS ---

// Dark Mode Toggle
function initTheme() {
  const isDark = localStorage.getItem("hms_dark_mode") === "enabled";
  if (isDark) {
    document.body.classList.add("dark-mode");
    const icons = document.querySelectorAll(".theme-btn i");
    icons.forEach(icon => {
      icon.className = "fas fa-sun";
    });
  }
}

function toggleTheme() {
  const isDark = document.body.classList.toggle("dark-mode");
  localStorage.setItem("hms_dark_mode", isDark ? "enabled" : "disabled");
  const icons = document.querySelectorAll(".theme-btn i");
  icons.forEach(icon => {
    icon.className = isDark ? "fas fa-sun" : "fas fa-moon";
  });
}

// Responsive Navbar Toggle
function toggleMenu() {
  const navLinks = document.querySelector(".nav-links");
  if (navLinks) {
    navLinks.classList.toggle("show");
  }
}

// Global Notification Alert
function showToast(message, type = "success") {
  // Remove existing toast if visible
  const oldToast = document.querySelector(".toast");
  if (oldToast) oldToast.remove();

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <i class="toast-icon fas ${type === "success" ? "fa-check-circle" : "fa-exclamation-circle"}"></i>
    <span>${message}</span>
  `;
  document.body.appendChild(toast);

  // Trigger animation
  setTimeout(() => {
    toast.classList.add("show");
  }, 100);

  // Hide after 3.5s
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => {
      toast.remove();
    }, 400);
  }, 3500);
}

// Symptom / Doctor Suggestion engine
function suggestDepartmentAndDoctor(issueText) {
  const depts = db.getDepartments();
  const docs = db.getDoctors();
  
  if (!issueText) return null;
  
  const cleanIssue = issueText.toLowerCase().trim();
  
  // Find department that matches the health issue
  const matchingDept = depts.find(d => cleanIssue.includes(d.issue) || d.issue.includes(cleanIssue));
  
  if (matchingDept) {
    const matchingDocs = docs.filter(doc => doc.deptId === matchingDept.id);
    return {
      department: matchingDept,
      doctors: matchingDocs
    };
  }
  
  // Default to General Medicine if no matching department matches symptoms
  const genMedDept = depts.find(d => d.name === "General Medicine");
  const genMedDocs = docs.filter(doc => doc.deptId === genMedDept.id);
  return {
    department: genMedDept,
    doctors: genMedDocs
  };
}

// Document load bindings
document.addEventListener("DOMContentLoaded", () => {
  // Theme initialization
  initTheme();
  
  // Bind toggle theme button
  const themeToggle = document.querySelector(".theme-btn");
  if (themeToggle) {
    themeToggle.addEventListener("click", toggleTheme);
  }

  // Bind responsive nav menu
  const menuBtn = document.querySelector(".menu-toggle");
  if (menuBtn) {
    menuBtn.addEventListener("click", toggleMenu);
  }
});
