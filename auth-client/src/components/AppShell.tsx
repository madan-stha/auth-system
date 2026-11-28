import { Suspense, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { keyframes } from "@mui/material/styles";
import {
  ChartBar,
  Devices,
  List as ListIcon,
  ShieldCheck,
  SignOut,
  User as UserIcon,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "../context/auth-context";
import { EASE } from "../theme";

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

const riseIn = keyframes`
  from { opacity: 0; transform: translateY(24px); }
  to { opacity: 1; transform: translateY(0); }
`;

function NavLinkButton({ item, onClick }: { item: NavItem; onClick?: () => void }) {
  return (
    <Button
      component={NavLink}
      to={item.to}
      onClick={onClick}
      startIcon={item.icon}
      color="inherit"
      sx={{
        fontSize: "0.875rem",
        lineHeight: "1.25rem",
        color: "text.secondary",
        "&.active": { color: "text.primary", bgcolor: "action.selected" },
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      {item.label}
    </Button>
  );
}

/** Menu icon that turns into a close icon instead of swapping instantly. */
function MenuToggleIcon({ open }: { open: boolean }) {
  const icon = (visible: boolean) => ({
    position: "absolute" as const,
    inset: 0,
    display: "grid",
    placeItems: "center",
    opacity: visible ? 1 : 0,
    transform: visible ? "rotate(0deg) scale(1)" : "rotate(-90deg) scale(0.6)",
    transition: `opacity 300ms ${EASE}, transform 500ms ${EASE}`,
  });
  return (
    <Box sx={{ position: "relative", width: 24, height: 24 }}>
      <Box sx={icon(!open)}>
        <ListIcon size={24} />
      </Box>
      <Box sx={icon(open)}>
        <X size={24} />
      </Box>
    </Box>
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const items: NavItem[] = [
    { to: "/profile", label: "Profile", icon: <UserIcon size={18} /> },
    { to: "/sessions", label: "Sessions", icon: <Devices size={18} /> },
    ...(user?.role === "admin"
      ? [{ to: "/admin", label: "Admin", icon: <ChartBar size={18} /> }]
      : []),
  ];

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
      setMenuOpen(false);
      navigate("/login", { replace: true });
    }
  };

  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <Box
        component="header"
        // Above the mobile menu (a Drawer, z-index 1200) so the toggle stays
        // visible and the menu can be closed from the same button.
        sx={{ position: "sticky", top: 0, zIndex: 1300, px: 2, pt: 2 }}
      >
        <Box
          component="nav"
          aria-label="Main"
          sx={{
            mx: "auto",
            maxWidth: 960,
            display: "flex",
            alignItems: "center",
            gap: 1,
            px: 1.5,
            py: 1,
            borderRadius: "16px",
            border: 1,
            borderColor: "divider",
            bgcolor: "rgba(var(--mui-palette-background-paperChannel) / 0.72)",
            backdropFilter: "blur(16px)",
          }}
        >
          <Stack
            component={NavLink}
            to="/profile"
            direction="row"
            alignItems="center"
            spacing={1}
            sx={{
              color: "text.primary",
              textDecoration: "none",
              mr: 2,
              borderRadius: "8px",
              "&:focus-visible": {
                outline: "2px solid var(--mui-palette-primary-main)",
                outlineOffset: 2,
              },
            }}
          >
            <ShieldCheck size={24} weight="duotone" />
            <Typography variant="subtitle1" component="span">
              Auth System
            </Typography>
          </Stack>

          <Stack
            direction="row"
            spacing={0.5}
            sx={{ display: { xs: "none", sm: "flex" }, flex: 1 }}
          >
            {items.map((item) => (
              <NavLinkButton key={item.to} item={item} />
            ))}
          </Stack>

          <Stack
            direction="row"
            alignItems="center"
            spacing={1.5}
            sx={{ display: { xs: "none", sm: "flex" } }}
          >
            <Typography
              variant="body2"
              color="text.secondary"
              noWrap
              sx={{ maxWidth: 200, display: { xs: "none", md: "block" } }}
            >
              {user?.email}
            </Typography>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<SignOut size={16} />}
              onClick={handleLogout}
              disabled={signingOut}
            >
              {signingOut ? "Logging out" : "Log out"}
            </Button>
          </Stack>

          <IconButton
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            sx={{ display: { xs: "inline-flex", sm: "none" }, ml: "auto" }}
          >
            <MenuToggleIcon open={menuOpen} />
          </IconButton>
        </Box>
      </Box>

      <Drawer
        anchor="top"
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        slotProps={{
          paper: {
            sx: {
              height: "100dvh",
              pt: 12,
              px: 3,
              bgcolor: "rgba(var(--mui-palette-background-defaultChannel) / 0.94)",
              backdropFilter: "blur(24px)",
            },
          },
        }}
        sx={{ display: { sm: "none" } }}
      >
        <Stack spacing={1} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
          {[...items, null].map((item, i) => (
            <Box
              component="li"
              key={item?.to ?? "logout"}
              sx={{
                // Links arrive in reading order, 60ms apart, within 400ms total
                animation: `${riseIn} 500ms ${EASE} both`,
                animationDelay: `${Math.min(i * 60, 400 - 60)}ms`,
              }}
            >
              {item ? (
                <Button
                  component={NavLink}
                  to={item.to}
                  onClick={() => setMenuOpen(false)}
                  startIcon={item.icon}
                  color="inherit"
                  fullWidth
                  sx={{
                    justifyContent: "flex-start",
                    py: 1.5,
                    fontSize: "1.125rem",
                    lineHeight: "1.75rem",
                    "&.active": { bgcolor: "action.selected" },
                  }}
                >
                  {item.label}
                </Button>
              ) : (
                <Button
                  onClick={handleLogout}
                  disabled={signingOut}
                  startIcon={<SignOut size={18} />}
                  color="inherit"
                  fullWidth
                  sx={{
                    justifyContent: "flex-start",
                    py: 1.5,
                    fontSize: "1.125rem",
                    lineHeight: "1.75rem",
                  }}
                >
                  {signingOut ? "Logging out" : "Log out"}
                </Button>
              )}
            </Box>
          ))}
        </Stack>
      </Drawer>

      <Box
        component="main"
        id="main"
        tabIndex={-1}
        key={pathname}
        sx={{
          flex: 1,
          width: "100%",
          maxWidth: 960,
          mx: "auto",
          px: 2,
          py: { xs: 4, sm: 6 },
          outline: "none",
          animation: `${riseIn} 500ms ${EASE} both`,
        }}
      >
        {/* Only the page area waits for a lazily loaded page; the nav stays. */}
        <Suspense
          fallback={
            <Stack spacing={2} aria-busy="true" aria-label="Loading page">
              <Skeleton variant="text" width={200} height={40} />
              <Skeleton variant="rounded" height={160} sx={{ borderRadius: "16px" }} />
            </Stack>
          }
        >
          <Outlet />
        </Suspense>
      </Box>

      <Box component="footer" sx={{ px: 2, pb: 3 }}>
        <Typography
          variant="caption"
          color="text.secondary"
          component="p"
          sx={{ maxWidth: 960, mx: "auto" }}
        >
          Auth System ·{" "}
          <Link
            href="https://github.com/madan-stha/auth-system"
            target="_blank"
            rel="noreferrer"
            color="inherit"
          >
            Source on GitHub
          </Link>
        </Typography>
      </Box>
    </Box>
  );
}
