import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import UploadProject from './pages/UploadProject';
import DependencyGraph from './pages/DependencyGraph';
import RiskAssessment from './pages/RiskAssessment';
import Recommendations from './pages/Recommendations';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import ScanHistory from './pages/ScanHistory';
import Signup from './pages/Signup';
import Login from './pages/Login';

// Simple route guard to protect dashboard pages
const ProtectedRoute: React.FC = () => {
  const user = localStorage.getItem('user');
  if (!user) {
    return <Navigate to="/signup" replace />;
  }
  return <Outlet />;
};

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        {/* Authentication Routes (Standalone) */}
        <Route path="/signup" element={<Signup />} />
        <Route path="/login" element={<Login />} />

        {/* Protected Dashboard/Main Layout Routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="upload" element={<UploadProject />} />
            <Route path="graph" element={<DependencyGraph />} />
            <Route path="risk" element={<RiskAssessment />} />
            <Route path="recommendations" element={<Recommendations />} />
            <Route path="reports" element={<Reports />} />
            <Route path="history" element={<ScanHistory />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
