import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The macOS webview the app requires (13.3) is Safari 16.4 or newer.
  build: { target: 'safari16.4', chunkSizeWarningLimit: 1500 },
  server: { watch: { ignored: ['**/src-tauri/**'] } },
});
