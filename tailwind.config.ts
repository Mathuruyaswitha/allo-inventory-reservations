import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1f2933",
        moss: "#4d7c50",
        clay: "#b35c44",
        linen: "#f7f3ea"
      }
    }
  },
  plugins: []
};

export default config;
