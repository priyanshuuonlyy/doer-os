/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        surface: {
          DEFAULT: '#0b1220',
          soft: '#111a2e',
          hover: '#16213b',
          stroke: '#1f2b45',
        },
        accent: {
          teal: '#7cf3d7',
          blue: '#7ab6ff',
          amber: '#ffb37d',
        },
      },
      boxShadow: {
        glow: '0 10px 40px rgba(124, 243, 215, 0.16)',
        panel: '0 18px 60px rgba(0, 0, 0, 0.35)',
      },
      keyframes: {
        typing: {
          '0%, 60%, 100%': { transform: 'translateY(0)', opacity: 0.2 },
          '30%': { transform: 'translateY(-4px)', opacity: 1 },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        typing: 'typing 1.2s ease-in-out infinite',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
