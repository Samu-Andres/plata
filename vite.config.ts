import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relativo: anda en usuario.github.io/<cualquier-repo>/ sin configurar el nombre.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registro simple: la versión nueva entra en la próxima apertura y nunca recarga con un gasto a medio escribir.
      injectRegister: 'script-defer',
      manifest: {
        name: 'Plata',
        short_name: 'Plata',
        description: 'Cuentas y gastos, en el teléfono y sin conexión',
        lang: 'es-AR',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#121416',
        theme_color: '#121416',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png}'] },
    }),
  ],
})
