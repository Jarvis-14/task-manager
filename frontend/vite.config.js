import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// WHY a dev proxy: the frontend calls the relative URL "/api/tasks" (never
// "http://localhost:3000/..."). In development, Vite forwards /api to the API.
// In Kubernetes later, an Ingress (or nginx) will do the same job. Because the URL
// is relative, the SAME built frontend works in every environment without a
// rebuild, and the browser never needs CORS.
const apiTarget = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': apiTarget },
  },
});
