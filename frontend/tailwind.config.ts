import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#2ea043",
          hover: "#238636"
        },
        info: "#58a6ff",
        warning: "#d29922",
        danger: "#f85149",
        success: "#3fb950"
      }
    }
  },
  plugins: []
};

export default config;
