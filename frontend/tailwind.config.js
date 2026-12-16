/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "-apple-system", "sans-serif"],
        display: ['"Playfair Display"', "Georgia", "serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      colors: {
        ivory: {
          50: "#FDFBF7",
          100: "#FAF7F2",
          200: "#F3ECE0",
          300: "#E6DAC6",
        },
        navy: {
          950: "#081124",
          900: "#0D1B36",
          800: "#132447",
          700: "#1F355E",
        },
        gold: {
          200: "#FAEAB8",
          300: "#F2D47E",
          400: "#DFB84D",
          500: "#C99A2E",
          600: "#A87E1E",
        },
      },
    },
  },
  plugins: [],
};
