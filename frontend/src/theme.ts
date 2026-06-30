/**
 * Theme tokens for SOURDATE (Archetype: Organic & Earthy, light, high contrast).
 */
export const colors = {
  bg: "#FDFDFB",
  bgAlt: "#F4F2EC",
  bgScanner: "#121212",
  card: "#FFFFFF",
  border: "#E5E2DA",
  borderDark: "#CDC9BD",

  text: "#0C101A",
  textSecondary: "#494E5A",
  textMuted: "#8A8E99",

  primary: "#D9480F", // Rust orange CTA
  primaryDark: "#B0370A",
  primarySoft: "#FDECE2",

  success: "#2B8A3E",
  successSoft: "#E4F5E9",
  warning: "#E67700",
  warningSoft: "#FFF4DE",
  danger: "#C92A2A",
  dangerSoft: "#FDE5E5",

  info: "#1864AB",
  infoSoft: "#E2EEF8",
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 20,
  xl: 28,
  pill: 999,
};

export const spacing = (n: number) => n * 8;

export const fonts = {
  heading: "System",
  body: "System",
};

export const typography = {
  h1: { fontSize: 34, fontWeight: "900" as const, letterSpacing: -0.5 },
  h2: { fontSize: 26, fontWeight: "800" as const, letterSpacing: -0.3 },
  h3: { fontSize: 20, fontWeight: "700" as const },
  body: { fontSize: 16, lineHeight: 24, fontWeight: "500" as const },
  bodyLg: { fontSize: 18, lineHeight: 28, fontWeight: "500" as const },
  small: { fontSize: 14, lineHeight: 20, fontWeight: "500" as const },
  label: { fontSize: 13, lineHeight: 18, fontWeight: "700" as const, letterSpacing: 0.4, textTransform: "uppercase" as const },
};

export const shadows = {
  sm: {
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  md: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
};
