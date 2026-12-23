import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

// the headers Vercel sends, so `npm run preview` tries the build under the same rules
const { headers } = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')).headers[0]

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  preview: { headers: Object.fromEntries(headers.map((h: { key: string; value: string }) => [h.key, h.value])) },
  build: {
    // the libraries in their own file: publishing the app again does not make people download them again
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'vendor', test: /node_modules[\\/](react|react-dom|scheduler|@supabase)[\\/]/ }] } } },
  },
})
