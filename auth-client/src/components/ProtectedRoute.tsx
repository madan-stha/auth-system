import { Navigate, Outlet, useLocation } from "react-router-dom";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import { useAuth, type Role } from "../context/auth-context";
import { ForbiddenNotice } from "./Notices";

/** Shaped like the app shell, shown while the session is being restored. */
export function AppSkeleton() {
  return (
    <Box aria-busy="true" aria-label="Loading" sx={{ px: 2, pt: 2 }}>
      <Skeleton
        variant="rounded"
        height={56}
        sx={{ maxWidth: 960, mx: "auto", borderRadius: "16px" }}
      />
      <Stack spacing={2} sx={{ maxWidth: 960, mx: "auto", py: 6 }}>
        <Skeleton variant="text" width={200} height={40} />
        <Skeleton variant="rounded" height={160} sx={{ borderRadius: "16px" }} />
      </Stack>
    </Box>
  );
}

/** Children render only for signed-in users; others go to /login and come back. */
export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <AppSkeleton />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Login and register: signed-in users are sent to where they were going. */
export function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: Location } | null)?.from?.pathname;

  if (loading) return null;
  if (user) return <Navigate to={from ?? "/profile"} replace />;
  return <Outlet />;
}

/** Renders the route only for the given role; explains why otherwise. */
export function RequireRole({ role }: { role: Role }) {
  const { user } = useAuth();
  if (user?.role !== role) return <ForbiddenNotice />;
  return <Outlet />;
}
