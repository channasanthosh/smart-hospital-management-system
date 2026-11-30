import React, { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import CareMindWidget from "./components/CareMindWidget";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import { AppProvider } from "./context/AppContext";
import HomePage from "./pages/HomePage";

const AppointmentPage = lazy(() => import("./pages/AppointmentPage"));
const LoginPage = lazy(() => import("./pages/AuthPages"));
const PatientDashboard = lazy(() => import("./pages/PatientDashboard"));
const DoctorDashboard = lazy(() => import("./pages/DoctorDashboard"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const LiveBoardPage = lazy(() => import("./pages/LiveBoardPage"));
const ReportAnalyzerPage = lazy(() => import("./pages/ReportAnalyzerPage"));
const DepartmentsPage = lazy(() => import("./pages/DirectoryPages").then((m) => ({ default: m.DepartmentsPage })));
const DoctorsPage = lazy(() => import("./pages/DirectoryPages").then((m) => ({ default: m.DoctorsPage })));
const ServicesPage = lazy(() => import("./pages/DirectoryPages").then((m) => ({ default: m.ServicesPage })));
const CareMindPage = lazy(() => import("./pages/DirectoryPages").then((m) => ({ default: m.CareMindPage })));
const ContactEmergencyPage = lazy(() => import("./pages/DirectoryPages").then((m) => ({ default: m.ContactEmergencyPage })));

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Navbar />
        <Suspense fallback={<div className="container" style={{ padding: "48px 0", textAlign: "center" }}>Loading...</div>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/departments" element={<DepartmentsPage />} />
            <Route path="/doctors" element={<DoctorsPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/appointment" element={<AppointmentPage />} />
            <Route path="/caremind" element={<CareMindPage />} />
            <Route path="/live-board" element={<LiveBoardPage />} />
            <Route path="/report-analyzer" element={<ReportAnalyzerPage />} />
            <Route path="/contact" element={<ContactEmergencyPage />} />
            <Route path="/login/:role" element={<LoginPage />} />
            <Route path="/patient" element={<PatientDashboard />} />
            <Route path="/doctor" element={<DoctorDashboard />} />
            <Route path="/admin" element={<AdminDashboard />} />
          </Routes>
        </Suspense>
        <Footer />
        <CareMindWidget />
      </BrowserRouter>
    </AppProvider>
  );
}
