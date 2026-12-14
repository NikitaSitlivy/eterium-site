import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { isPublicSupabaseKey } from './src/lib/authSafety'

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, '.', 'VITE_')
  if (command === 'build' && (!env.VITE_SUPABASE_URL || !(env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY))) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and a public key in .env.local or the build environment.')
  }
  const publicKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY
  if (publicKey && !isPublicSupabaseKey(publicKey)) throw new Error('Only a publishable key or an anon-role JWT may be used in the browser.')
  return {
  cacheDir: '.vite',
  plugins: [vue()],
  server: {
    port: 5173,
    host: true
  },
  build: {
    target: 'esnext',
    modulePreload: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('vite/preload-helper')) return 'vendor-misc'
          if (!id.includes('node_modules')) return

          if (id.includes('/three/')) return 'vendor-three'
          if (id.includes('/gsap/')) return 'vendor-gsap'
          if (id.includes('/@supabase/')) return 'vendor-supabase'
          if (id.includes('/vue/') || id.includes('/vue-router/')) return 'vendor-vue'

          return 'vendor-misc'
        }
      }
    }
  }
  }
})
