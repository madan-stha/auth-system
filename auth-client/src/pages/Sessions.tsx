import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
  Desktop,
  DeviceMobile,
  ShieldCheck,
  SignOut,
} from "@phosphor-icons/react";
import { authApi, type Session } from "../api/auth";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../context/auth-context";
import {
  describeUserAgent,
  formatDateTime,
  isMobileUserAgent,
  timeAgo,
} from "../lib/format";
import PageHeader from "../components/PageHeader";

function SessionCardSkeleton() {
  return (
    <Card sx={{ p: 3 }}>
      <Stack direction="row" spacing={2} alignItems="center">
        <Skeleton variant="rounded" width={48} height={48} sx={{ borderRadius: "12px" }} />
        <Stack sx={{ flex: 1 }}>
          <Skeleton variant="text" width="40%" height={28} />
          <Skeleton variant="text" width="70%" />
        </Stack>
      </Stack>
    </Card>
  );
}

interface SessionCardProps {
  session: Session;
  busy: boolean;
  onRevoke: (session: Session) => void;
}

function SessionCard({ session, busy, onRevoke }: SessionCardProps) {
  const device = describeUserAgent(session.userAgent);
  const DeviceIcon = isMobileUserAgent(session.userAgent) ? DeviceMobile : Desktop;

  return (
    <Card
      component="li"
      sx={{
        p: 3,
        listStyle: "none",
        borderColor: session.current ? "primary.main" : "divider",
      }}
    >
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        alignItems={{ xs: "flex-start", sm: "center" }}
      >
        <Stack
          alignItems="center"
          justifyContent="center"
          sx={{
            width: 48,
            height: 48,
            borderRadius: "12px",
            bgcolor: "action.hover",
            flexShrink: 0,
          }}
        >
          <DeviceIcon size={24} aria-hidden />
        </Stack>

        <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            <Typography variant="subtitle1" component="h2">
              {device}
            </Typography>
            {session.current && (
              <Chip size="small" color="primary" label="This device" />
            )}
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {session.ip ?? "Unknown IP"} · Active{" "}
            <time dateTime={session.lastActiveAt} title={formatDateTime(session.lastActiveAt)}>
              {timeAgo(session.lastActiveAt)}
            </time>
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Signed in{" "}
            <time dateTime={session.startedAt}>{formatDateTime(session.startedAt)}</time>
          </Typography>
        </Stack>

        {!session.current && (
          <Button
            variant="outlined"
            color="inherit"
            size="small"
            startIcon={<SignOut size={16} />}
            onClick={() => onRevoke(session)}
            disabled={busy}
            aria-label={`Sign out ${device}`}
          >
            {busy ? "Signing out" : "Sign out"}
          </Button>
        )}
      </Stack>
    </Card>
  );
}

export default function Sessions() {
  const { logoutAll } = useAuth();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [endingAll, setEndingAll] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    setSessions(null);
    try {
      setSessions(await authApi.sessions());
    } catch (err) {
      setLoadError(getErrorMessage(err, "We couldn't load your sessions."));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const revoke = async (session: Session) => {
    setRevoking(session.id);
    setActionError(null);
    setNotice(null);
    try {
      await authApi.revokeSession(session.id);
      setSessions((all) => all?.filter((s) => s.id !== session.id) ?? null);
      setNotice(`Signed out ${describeUserAgent(session.userAgent)}.`);
    } catch (err) {
      setActionError(getErrorMessage(err, "We couldn't sign out that device."));
    } finally {
      setRevoking(null);
    }
  };

  const endAll = async () => {
    setEndingAll(true);
    try {
      await logoutAll();
      navigate("/login", { replace: true });
    } catch (err) {
      setConfirmOpen(false);
      setActionError(getErrorMessage(err, "We couldn't log out every device."));
    } finally {
      setEndingAll(false);
    }
  };

  const others = sessions?.filter((s) => !s.current) ?? [];
  const current = sessions?.find((s) => s.current);

  return (
    <>
      <PageHeader
        title="Sessions"
        description="Devices that are signed in to your account."
        action={
          <Button
            variant="outlined"
            color="error"
            startIcon={<SignOut size={18} />}
            onClick={() => setConfirmOpen(true)}
            disabled={!sessions || endingAll}
          >
            Log out of all devices
          </Button>
        }
      />

      <Stack spacing={2}>
        {notice && (
          <Alert severity="success" onClose={() => setNotice(null)}>
            {notice}
          </Alert>
        )}
        {actionError && (
          <Alert severity="error" role="alert" onClose={() => setActionError(null)}>
            {actionError}
          </Alert>
        )}

        {loadError ? (
          <Alert
            severity="error"
            role="alert"
            action={
              <Button color="inherit" size="small" onClick={load}>
                Try again
              </Button>
            }
          >
            {loadError}
          </Alert>
        ) : !sessions ? (
          <Stack spacing={2} aria-busy="true" aria-label="Loading sessions">
            <SessionCardSkeleton />
            <SessionCardSkeleton />
          </Stack>
        ) : (
          <Stack component="ul" spacing={2} sx={{ m: 0, p: 0 }}>
            {current && (
              <SessionCard session={current} busy={false} onRevoke={revoke} />
            )}
            {others.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                busy={revoking === session.id}
                onRevoke={revoke}
              />
            ))}
          </Stack>
        )}

        {sessions && others.length === 0 && (
          <Card sx={{ p: 3, bgcolor: "action.hover", borderStyle: "dashed" }}>
            <Stack direction="row" spacing={2} alignItems="center">
              <ShieldCheck
                size={32}
                weight="duotone"
                aria-hidden
                style={{ flexShrink: 0 }}
              />
              <Stack>
                <Typography variant="subtitle1" component="h2">
                  No other devices are signed in
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  When you log in somewhere else, that device appears here and
                  you can sign it out at any time.
                </Typography>
              </Stack>
            </Stack>
          </Card>
        )}
      </Stack>

      <Dialog
        open={confirmOpen}
        onClose={() => !endingAll && setConfirmOpen(false)}
        aria-labelledby="logout-all-title"
        slotProps={{ paper: { sx: { borderRadius: "16px" } } }}
      >
        <DialogTitle id="logout-all-title">Log out of all devices?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Every session ends, including this one, and you'll need to log in
            again on each device. Access tokens already issued stay valid for
            up to 15 minutes.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button
            color="inherit"
            onClick={() => setConfirmOpen(false)}
            disabled={endingAll}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={endAll}
            disabled={endingAll}
          >
            {endingAll ? "Logging out" : "Log out everywhere"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
