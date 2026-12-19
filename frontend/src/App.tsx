import React from "react";
import { MotionConfig } from "framer-motion";
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { isStaticDemoMode } from "./api";
import { AtlasAssistant } from "./components/AtlasAssistant";
import { Footer } from "./components/Footer";
import { Navbar } from "./components/Navbar";
import { AuthProvider, useAuth } from "./context/AuthContext";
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

const RequireAuth: React.FC<{ children: React.ReactElement; reason?: "detail" | "search" }> = ({
  children,
  reason = "search",
}) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center text-sm text-slate-500 dark:text-slate-400">
        Vérification de votre session...
      </div>
    );
  }

  if (!user) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/connexion?mode=register&reason=${reason}&redirect=${redirect}`} replace />;
  }

  return children;
};

export const App: React.FC = () => {
  const Router = isStaticDemoMode ? HashRouter : BrowserRouter;
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <Router>
          <div className="min-h-screen flex flex-col">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/connexion" element={<LoginPage />} />
                <Route
                  path="/recherche"
                  element={
                    <RequireAuth reason="search">
                      <SearchPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/biens/:id"
                  element={
                    <RequireAuth reason="detail">
                      <PropertyDetailPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/dashboard"
                  element={
                    <RequireAuth reason="search">
                      <DashboardPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/favoris-alertes"
                  element={
                    <RequireAuth>
                      <FavoritesAlertsPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/visites"
                  element={
                    <RequireAuth>
                      <VisitsPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/gestion"
                  element={
                    <RequireAuth>
                      <ManagePortalPage />
                    </RequireAuth>
                  }
                />
                <Route path="/architecture" element={<ArchitecturePage />} />
                <Route path="/supervision" element={<SupervisionPage />} />
              </Routes>
            </main>
            <Footer />
            <AtlasAssistant />
          </div>
        </Router>
      </AuthProvider>
    </MotionConfig>
  );
};

export default App;
