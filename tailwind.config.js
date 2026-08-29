/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0f172a',
        surface: '#111c33',
        card: '#1a2743',
        edge: '#2a3a5c',
        muted: '#8fa3c7',
        accent: '#4ade80',
        accent2: '#38bdf8',
        // Deliberately no "danger" red. A miss is amber, never red.
        soft: '#fbbf24',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'Segoe UI', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
