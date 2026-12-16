/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#070C1B",
          900: "#0B132B",
          800: "#0F172A",
          700: "#1E293B",
        },
        gold: {
          400: "#E5C158",
          500: "#D4AF37",
          600: "#B8962E",
        },
      },
    },
  },
  plugins: [],
};
