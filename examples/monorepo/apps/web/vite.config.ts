import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Locally, /api goes to the API on :3000. Deployed, the app calls VITE_API_URL instead.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:3000" } },
});
