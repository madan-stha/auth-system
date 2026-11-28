import { useEffect, useState, type ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { ArrowRight, Devices } from "@phosphor-icons/react";
import { useAuth } from "../context/auth-context";
import { authApi, type User } from "../api/auth";
import { getErrorMessage } from "../api/errors";
import { formatDate } from "../lib/format";
import PageHeader from "../components/PageHeader";

function initials(user: Pick<User, "name" | "email">): string {
  const source = user.name?.trim() || user.email;
  return source
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      spacing={{ xs: 0.5, sm: 2 }}
      sx={{ py: 2 }}
    >
      <Typography
        variant="subtitle2"
        color="text.secondary"
        sx={{ width: { sm: 160 }, flexShrink: 0 }}
      >
        {label}
      </Typography>
      <Box sx={{ minWidth: 0, wordBreak: "break-word" }}>{value}</Box>
    </Stack>
  );
}

export default function Profile() {
  const { user } = useAuth();
  const [details, setDetails] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The context has the basics; /users/me adds "member since".
  useEffect(() => {
    authApi
      .me()
      .then(setDetails)
      .catch((err) =>
        setError(getErrorMessage(err, "We couldn't load your account details."))
      );
  }, []);

  if (!user) return null;

  return (
    <>
      <PageHeader
        title="Profile"
        description="Your account details as stored on the server."
      />

      <Card sx={{ p: { xs: 3, sm: 4 } }}>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
          <Stack
            alignItems="center"
            justifyContent="center"
            aria-hidden
            sx={{
              width: 56,
              height: 56,
              borderRadius: "12px",
              bgcolor: "primary.main",
              color: "primary.contrastText",
              fontWeight: 600,
              fontSize: "1.25rem",
              lineHeight: "1.75rem",
              flexShrink: 0,
            }}
          >
            {initials(user)}
          </Stack>
          <Stack sx={{ minWidth: 0 }}>
            <Typography variant="h6" component="h2" noWrap>
              {user.name || "No name set"}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {user.email}
            </Typography>
          </Stack>
        </Stack>

        <Divider />
        <Field label="Email" value={<Typography>{user.email}</Typography>} />
        <Divider />
        <Field
          label="Role"
          value={
            <Chip
              size="small"
              label={user.role === "admin" ? "Administrator" : "User"}
              color={user.role === "admin" ? "primary" : "default"}
              variant={user.role === "admin" ? "filled" : "outlined"}
            />
          }
        />
        <Divider />
        <Field
          label="Member since"
          value={
            details?.createdAt ? (
              <Typography>{formatDate(details.createdAt)}</Typography>
            ) : error ? (
              <Typography color="text.secondary">Unavailable</Typography>
            ) : (
              <Skeleton variant="text" width={120} />
            )
          }
        />
        <Divider />
        <Field
          label="Account ID"
          value={
            <Typography sx={{ fontVariantNumeric: "tabular-nums" }}>
              {user.id}
            </Typography>
          }
        />

        {error && (
          <Alert severity="warning" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </Card>

      <Card sx={{ p: 3, mt: 2 }}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={2}
          alignItems={{ xs: "flex-start", sm: "center" }}
        >
          <Devices size={32} weight="duotone" aria-hidden style={{ flexShrink: 0 }} />
          <Stack sx={{ flex: 1 }}>
            <Typography variant="subtitle1" component="h2">
              Where you're signed in
            </Typography>
            <Typography variant="body2" color="text.secondary">
              See every device with access to your account and sign out the
              ones you don't recognise.
            </Typography>
          </Stack>
          <Button
            component={RouterLink}
            to="/sessions"
            variant="outlined"
            endIcon={<ArrowRight size={18} />}
          >
            Manage sessions
          </Button>
        </Stack>
      </Card>
    </>
  );
}
