import { createTheme } from "@mui/material/styles";

/** Decelerating curve used for every transition. */
export const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const FONT = '"Geist Variable", system-ui, sans-serif';

/**
 * Design tokens:
 * - Type: Geist only; every variant maps to a named text style on the
 *   Tailwind type scale (Heading 1..6, Title, Body, Button, Caption).
 * - Spacing: MUI's 8px unit; only 0.5/1/1.5/2/3/4/5/6/8 are used
 *   (4/8/12/16/24/32/40/48/64px).
 * - Radius: 8px base; cards 16px; nested radii = outer - gap.
 * - Dark mode follows the OS and uses flat, approved backgrounds.
 */
export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "media" },
  shape: { borderRadius: 8 },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: "#1d4ed8" },
        background: { default: "#f4f4f5", paper: "#ffffff" },
        divider: "#e4e4e7",
      },
    },
    dark: {
      palette: {
        primary: { main: "#93b4ff" },
        background: { default: "#181818", paper: "#1f1f1f" },
        divider: "#313131",
      },
    },
  },
  typography: {
    fontFamily: FONT,
    // Heading 1..6
    h1: { fontSize: "3.75rem", lineHeight: 1, fontWeight: 600 },
    h2: { fontSize: "3rem", lineHeight: 1, fontWeight: 600 },
    h3: { fontSize: "2.25rem", lineHeight: "2.5rem", fontWeight: 600 },
    h4: { fontSize: "1.875rem", lineHeight: "2.25rem", fontWeight: 600 },
    h5: { fontSize: "1.5rem", lineHeight: "2rem", fontWeight: 600 },
    h6: { fontSize: "1.25rem", lineHeight: "1.75rem", fontWeight: 600 },
    // Title 2 / Title 4
    subtitle1: { fontSize: "1.125rem", lineHeight: "1.75rem", fontWeight: 500 },
    subtitle2: { fontSize: "0.875rem", lineHeight: "1.25rem", fontWeight: 500 },
    // Body 3 / Body 6
    body1: { fontSize: "1rem", lineHeight: "1.5rem", fontWeight: 400 },
    body2: { fontSize: "0.875rem", lineHeight: "1.25rem", fontWeight: 400 },
    // Button-md
    button: {
      fontSize: "1rem",
      lineHeight: "1.5rem",
      fontWeight: 600,
      textTransform: "none",
    },
    // Caption 5 / Caption 3
    caption: { fontSize: "0.75rem", lineHeight: "1rem", fontWeight: 400 },
    overline: {
      fontSize: "0.75rem",
      lineHeight: "1rem",
      fontWeight: 600,
      textTransform: "none",
      letterSpacing: 0,
    },
  },
  transitions: {
    easing: {
      easeInOut: EASE,
      easeOut: EASE,
      easeIn: EASE,
      sharp: EASE,
    },
  },
  components: {
    MuiTypography: {
      defaultProps: {
        // MUI renders subtitles as <h6> by default, which turns every label
        // into a heading for screen readers. Real headings set `component`.
        variantMapping: {
          subtitle1: "p",
          subtitle2: "p",
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          padding: "8px 12px",
          borderRadius: 8,
          transition: `background-color 300ms ${EASE}, transform 300ms ${EASE}, border-color 300ms ${EASE}`,
          "&:active": { transform: "scale(0.98)" },
          "&.Mui-focusVisible": {
            outline: "2px solid var(--mui-palette-primary-main)",
            outlineOffset: 2,
          },
        },
        sizeSmall: {
          padding: "4px 8px",
          fontSize: "0.875rem",
          lineHeight: "1.25rem",
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          transition: `background-color 300ms ${EASE}, transform 300ms ${EASE}`,
          "&:active": { transform: "scale(0.98)" },
          "&.Mui-focusVisible": {
            outline: "2px solid var(--mui-palette-primary-main)",
            outlineOffset: 2,
          },
        },
      },
    },
    MuiCard: {
      defaultProps: { variant: "outlined" },
      styleOverrides: { root: { borderRadius: 16 } },
    },
    MuiPaper: {
      styleOverrides: { root: { backgroundImage: "none" } },
    },
    MuiTextField: {
      defaultProps: { fullWidth: true },
    },
    MuiOutlinedInput: {
      styleOverrides: { root: { borderRadius: 8 } },
    },
    MuiAlert: {
      styleOverrides: { root: { borderRadius: 8, alignItems: "center" } },
    },
    MuiChip: {
      styleOverrides: { root: { borderRadius: 8, fontWeight: 500 } },
    },
    MuiSkeleton: {
      defaultProps: { animation: "wave" },
    },
    MuiLink: {
      styleOverrides: {
        root: {
          fontWeight: 500,
          "&:focus-visible": {
            outline: "2px solid var(--mui-palette-primary-main)",
            outlineOffset: 2,
            borderRadius: 4,
          },
        },
      },
    },
  },
});
