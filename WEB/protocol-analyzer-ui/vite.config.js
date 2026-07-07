import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

// https://vite.dev/config/
export default defineConfig({
    plugins: [preact()],
//  plugins: [preact({ prefreshEnabled: false })],
  resolve: {
    alias: {
      react: "preact/compat",
      "react-dom": "preact/compat"
    }
  },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"]
  }
})
