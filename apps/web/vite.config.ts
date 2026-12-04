import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], build: { manifest: true }, server: { proxy: { '/health': 'http://127.0.0.1:3001', '/api': 'http://127.0.0.1:3001' } }, preview: { proxy: { '/health': 'http://127.0.0.1:3001', '/api': 'http://127.0.0.1:3001' } } });
