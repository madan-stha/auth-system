import { useCallback, useEffect, useState, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
  ArrowClockwise,
  Crown,
  Devices,
  UserPlus,
  Users,
} from "@phosphor-icons/react";
import { authApi, type UsersSummary } from "../api/auth";
import { getErrorMessage } from "../api/errors";
import { formatDateTime } from "../lib/format";
import PageHeader from "../components/PageHeader";

interface StatProps {
  label: string;
  value: number | undefined;
  hint: string;
  icon: ReactNode;
}

function Stat({ label, value, hint, icon }: StatProps) {
  return (
    <Card sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography variant="subtitle2" color="text.secondary" component="h2">
            {label}
          </Typography>
          <Box sx={{ color: "text.secondary", display: "flex" }} aria-hidden>
            {icon}
          </Box>
        </Stack>
        {value === undefined ? (
          <Skeleton variant="text" width={64} height={40} />
        ) : (
          <Typography
            variant="h3"
            component="p"
            sx={{ fontVariantNumeric: "tabular-nums" }}
          >
            {value.toLocaleString()}
          </Typography>
        )}
        <Typography variant="caption" color="text.secondary">
          {hint}
        </Typography>
      </Stack>
    </Card>
  );
}

export default function Admin() {
  const [summary, setSummary] = useState<UsersSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSummary(await authApi.summary());
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't load the statistics."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const value = (n: number | undefined) => (loading ? undefined : n);

  return (
    <>
      <PageHeader
        title="Admin"
        description="Account and session statistics across the whole system."
        action={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<ArrowClockwise size={18} />}
            onClick={load}
            disabled={loading}
          >
            {loading ? "Refreshing" : "Refresh"}
          </Button>
        }
      />

      {error && (
        <Alert
          severity="error"
          role="alert"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={load}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "repeat(4, 1fr)" },
        }}
        aria-busy={loading}
      >
        <Stat
          label="Total users"
          value={value(summary?.totalUsers)}
          hint="Every registered account"
          icon={<Users size={20} />}
        />
        <Stat
          label="Administrators"
          value={value(summary?.admins)}
          hint="Accounts with the admin role"
          icon={<Crown size={20} />}
        />
        <Stat
          label="New this week"
          value={value(summary?.newUsersLast7Days)}
          hint="Sign-ups in the last 7 days"
          icon={<UserPlus size={20} />}
        />
        <Stat
          label="Active sessions"
          value={value(summary?.activeSessions)}
          hint="Signed-in devices right now"
          icon={<Devices size={20} />}
        />
      </Box>

      {summary && !loading && (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
          Updated {formatDateTime(summary.generatedAt)}
        </Typography>
      )}
    </>
  );
}
