import React from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';

// Layouts
import { Layout } from './components/layout/Layout';
import { ProtectedRoute } from './components/layout/ProtectedRoute';

// Pages
import { Dashboard } from './pages/Dashboard';
import { Jobs } from './pages/Jobs';
import { JobForm } from './pages/JobForm';

function App() {
  return (
    <HashRouter>
      <Routes>
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="jobs" element={<Jobs />} />
          <Route path="jobs/new" element={<JobForm />} />
          <Route path="jobs/:id" element={<JobForm />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

export default App;
