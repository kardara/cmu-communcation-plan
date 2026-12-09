import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  // All variables from .env files and the build machine (Vercel), not only VITE_ ones
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }

  // Link previews need an absolute image URL. On Vercel this resolves to the
  // production domain automatically; set SITE_URL to override (e.g. a custom domain).
  const host = env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL
  const siteUrl = (env.SITE_URL || (host ? `https://${host}` : '')).replace(/\/$/, '')

  // Supabase URL and anon (public) key. On Vercel they are set without the VITE_ prefix.
  // Never put the service-role key here: these values end up in the public JavaScript.
  const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL || ''
  const supabaseKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || env.SUPABASE_KEY || ''

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'site-url',
        transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl),
      },
    ],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseKey),
    },
  }
})
