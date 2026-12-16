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
        navy: {
          950: "#050A18",
          900: "#0B132B",
          800: "#0F172A",
          700: "#1E293B",
        },
        gold: {
          300: "#F3D98B",
          400: "#E5C158",
          500: "#D4AF37",
          600: "#B8962E",
        },
      },
    },
  },
  plugins: [],
};
