import React from "react";
import { MotionConfig } from "framer-motion";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Footer } from "./components/Footer";
import { Navbar } from "./components/Navbar";
import { AuthProvider } from "./context/AuthContext";
import { ArchitecturePage } from "./pages/ArchitecturePage";
import { DashboardPage } from "./pages/DashboardPage";
import { FavoritesAlertsPage } from "./pages/FavoritesAlertsPage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { ManagePortalPage } from "./pages/ManagePortalPage";
import { PropertyDetailPage } from "./pages/PropertyDetailPage";
import { SearchPage } from "./pages/SearchPage";
import { SupervisionPage } from "./pages/SupervisionPage";
import { VisitsPage } from "./pages/VisitsPage";

export const App: React.FC = () => {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen flex flex-col">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/recherche" element={<SearchPage />} />
                <Route path="/biens/:id" element={<PropertyDetailPage />} />
                <Route path="/favoris-alertes" element={<FavoritesAlertsPage />} />
                <Route path="/visites" element={<VisitsPage />} />
                <Route path="/gestion" element={<ManagePortalPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/architecture" element={<ArchitecturePage />} />
                <Route path="/supervision" element={<SupervisionPage />} />
                <Route path="/connexion" element={<LoginPage />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </MotionConfig>
  );
};

export default App;
