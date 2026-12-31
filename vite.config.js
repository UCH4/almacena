import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      strategies: 'injectManifest',
      srcDir: 'public',
      filename: 'sw.js',
      injectManifest: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024 // el lector de PDF tiene que andar sin conexión
      },
      manifest: {
        name: 'AlacenaApp — Compartida',
        short_name: 'AlacenaApp',
        description: 'Gestión colaborativa de alacena, stock y división de gastos',
        theme_color: '#7FC4B7',
        background_color: '#F4EDDF',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'es-AR',
        id: '/',
        share_target: {
          action: '/compartir',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'titulo',
            text: 'texto',
            files: [{ name: 'tickets', accept: ['image/*', 'application/pdf', 'text/html', 'text/plain'] }]
          }
        },
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ], 
  build: {
    rollupOptions: {
      output: {
        // Modificado a formato función para compatibilidad con Rolldown (Vite 8)
        manualChunks(id) {
          if (id.includes('firebase')) {
            return 'firebase';
          }
          if (id.includes('react') || id.includes('react-dom')) {
            return 'react-vendor';
          }
        }
      }
    }
  }
});