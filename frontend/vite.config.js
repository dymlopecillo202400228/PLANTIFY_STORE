import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    manifest: {
      name: 'Plantify | Plant and Gardening Store', short_name: 'Plantify',
      description: 'Shop plants and gardening essentials.', start_url: '/', scope: '/',
      display: 'standalone', orientation: 'portrait', theme_color: '#216943', background_color: '#f4f8f3',
      icons: [{src:'/icons/icon-192.png',sizes:'192x192',type:'image/png'}, {src:'/icons/icon-512.png',sizes:'512x512',type:'image/png'}, {src:'/icons/icon-maskable.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]
    },
    workbox: { globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2}'], navigateFallback: '/index.html', runtimeCaching: [
      {urlPattern: ({url,request}) => request.method === 'GET' && !request.headers.has('Authorization') && /\/api(?:\/v1)?\/(products|categories)(\/[^/]+)?$/.test(url.pathname), handler:'NetworkFirst', options:{cacheName:'plantify-public-catalog',networkTimeoutSeconds:5,expiration:{maxEntries:100,maxAgeSeconds:86400},cacheableResponse:{statuses:[200]}}},
      {urlPattern: ({request,url}) => request.destination === 'image' && !url.search && !/avatar|profile|private/i.test(url.pathname),handler:'CacheFirst',options:{cacheName:'plantify-images',expiration:{maxEntries:100,maxAgeSeconds:604800},cacheableResponse:{statuses:[0,200]}}}
    ] }
  })]
});
