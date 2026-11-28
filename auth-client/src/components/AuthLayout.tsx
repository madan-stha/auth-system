import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { ShieldCheck } from "@phosphor-icons/react";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

/** Centered card used by the login and register pages. */
export default function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <Box
      component="main"
      id="main"
      sx={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        px: 2,
        py: 6,
      }}
    >
      <Stack spacing={3} sx={{ width: "100%", maxWidth: 400 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <ShieldCheck size={28} weight="duotone" />
          <Typography variant="subtitle1" component="span">
            Auth System
          </Typography>
        </Stack>
        <Card sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={0.5} sx={{ mb: 3 }}>
            <Typography variant="h5" component="h1">
              {title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {subtitle}
            </Typography>
          </Stack>
          {children}
        </Card>
        <Typography variant="body2" color="text.secondary" textAlign="center">
          {footer}
        </Typography>
      </Stack>
    </Box>
  );
}
