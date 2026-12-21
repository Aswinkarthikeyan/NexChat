/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        nex: {
          bg: '#0B1020',
          secondary: '#111827',
          card: '#151D32',
          hover: '#1B2540',
          indigo: '#6366F1',
          violet: '#8B5CF6',
          online: '#22C55E',
          warning: '#F59E0B',
          error: '#EF4444',
          text: '#F8FAFC',
          muted: '#94A3B8',
          border: '#263248',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(99, 102, 241, 0.25)',
        card: '0 12px 32px rgba(0, 0, 0, 0.35)',
      },
    },
  },
  plugins: [],
};
