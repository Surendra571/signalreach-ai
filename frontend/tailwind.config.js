/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: "#F7F8FC",
          surface: "#FFFFFF",
          text: "#17172A",
          muted: "#777B91",
          violet: "#6554E8",
          blue: "#3C72E8",
          cyan: "#32C7D9",
          success: "#20A779",
          warning: "#E9A23B",
          error: "#DF5B66",
          border: "#E9EAF2",
          lavender: "#F0EEFF",
        },
        navy: {
          50: "#F7F8FC",
          100: "#E9EAF2",
          600: "#777B91",
          700: "#4A4E69",
          800: "#22243A",
          900: "#17172A",
        },
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};
