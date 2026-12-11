import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the built app works from any folder (or GitHub Pages).
// The port is fixed on purpose: your data is stored per address (localhost:5173),
// so the app must never silently move to another port.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173, strictPort: true, open: true },
  preview: { port: 4173, strictPort: true },
});
