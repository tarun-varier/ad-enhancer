import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#07070c",
          900: "#0b0c12",
          800: "#10121a",
          700: "#161824",
          600: "#1d2030",
          500: "#262a3d",
          400: "#3a3f57",
        },
        mint: {
          50: "#e6fff5",
          100: "#baffe0",
          200: "#7df7c0",
          300: "#3aeba2",
          400: "#10d88a",
          500: "#00bf75",
          600: "#00995c",
        },
        amber: {
          400: "#fbbf24",
          500: "#f59e0b",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(16, 216, 138, 0.25), 0 20px 60px -20px rgba(16, 216, 138, 0.35)",
        lift: "0 30px 80px -30px rgba(0, 0, 0, 0.8), 0 1px 0 rgba(255, 255, 255, 0.04) inset",
      },
      keyframes: {
        scanSweep: {
          "0%": { transform: "translateY(-100%)", opacity: "0" },
          "30%": { opacity: "1" },
          "100%": { transform: "translateY(100%)", opacity: "0" },
        },
        rise: {
          "0%": { transform: "translateY(12px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        popIn: {
          "0%": { transform: "scale(0.6)", opacity: "0" },
          "70%": { transform: "scale(1.05)", opacity: "1" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        ringPulse: {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(16, 216, 138, 0.5)" },
          "50%": { boxShadow: "0 0 0 14px rgba(16, 216, 138, 0)" },
        },
        fillBar: {
          "0%": { width: "0%" },
          "100%": { width: "var(--fill)" },
        },
      },
      animation: {
        scanSweep: "scanSweep 2.4s ease-in-out infinite",
        rise: "rise 0.5s cubic-bezier(0.16, 1, 0.3, 1) both",
        popIn: "popIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) both",
        ringPulse: "ringPulse 1.8s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
