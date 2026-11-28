import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Box from "@mui/material/Box";
import { AuthProvider } from "./context/AuthContext";
import AppShell from "./components/AppShell";
import {
  ProtectedRoute,
  PublicOnlyRoute,
  AppSkeleton,
  RequireRole,
} from "./components/ProtectedRoute";
import { NotFoundNotice } from "./components/Notices";
// Each page is its own chunk, downloaded when first visited.
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Profile = lazy(() => import("./pages/Profile"));
const Sessions = lazy(() => import("./pages/Sessions"));
const Admin = lazy(() => import("./pages/Admin"));

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<AppSkeleton />}>
          <Routes>
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Route>
  
            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<Navigate to="/profile" replace />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/sessions" element={<Sessions />} />
                <Route element={<RequireRole role="admin" />}>
                  <Route path="/admin" element={<Admin />} />
                </Route>
                {/* old URL of the admin page */}
                <Route path="/reports" element={<Navigate to="/admin" replace />} />
              </Route>
            </Route>
  
            <Route
              path="*"
              element={
                <Box component="main" id="main" sx={{ px: 2 }}>
                  <NotFoundNotice />
                </Box>
              }
            />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
