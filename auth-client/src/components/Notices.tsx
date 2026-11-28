import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Compass, LockKey } from "@phosphor-icons/react";

interface NoticeProps {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

/** A composed, centered message for empty, forbidden and not-found states. */
export function Notice({ icon, title, children, action }: NoticeProps) {
  return (
    <Stack
      spacing={2}
      alignItems="center"
      textAlign="center"
      sx={{ py: 8, maxWidth: 480, mx: "auto" }}
    >
      <Stack
        alignItems="center"
        justifyContent="center"
        sx={{
          width: 64,
          height: 64,
          borderRadius: "16px",
          bgcolor: "action.hover",
          color: "text.secondary",
        }}
      >
        {icon}
      </Stack>
      <Typography variant="h5" component="h1">
        {title}
      </Typography>
      <Typography color="text.secondary">{children}</Typography>
      {action}
    </Stack>
  );
}

export function ForbiddenNotice() {
  return (
    <Notice
      icon={<LockKey size={32} />}
      title="Admins only"
      action={
        <Button component={RouterLink} to="/profile" variant="contained">
          Go to your profile
        </Button>
      }
    >
      This page shows account statistics and is only available to
      administrators.
    </Notice>
  );
}

export function NotFoundNotice() {
  return (
    <Notice
      icon={<Compass size={32} />}
      title="Page not found"
      action={
        <Button component={RouterLink} to="/" variant="contained">
          Back to the app
        </Button>
      }
    >
      There is nothing at this address. Check the link, or head back to your
      profile.
    </Notice>
  );
}
