import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: '#020208',
        cyan: '#00f0ff',
        magenta: '#ff007f',
        violet: '#9d4edd',
        teal: '#6ff4d4',
        ember: '#ff9f68',
        cosmic: {
          dark: '#03000a',
          card: 'rgba(5, 2, 18, 0.6)',
          border: 'rgba(255, 255, 255, 0.08)',
        }
      },
      borderRadius: {
        shell: '2rem',
      },
      boxShadow: {
        glass: '0 8px 32px 0 rgba(0, 0, 0, 0.37)',
        neonCyan: '0 0 15px rgba(0, 240, 255, 0.4)',
        neonMagenta: '0 0 15px rgba(255, 0, 127, 0.4)',
        neonViolet: '0 0 15px rgba(157, 78, 221, 0.4)',
      },
      backgroundImage: {
        cosmicNebula:
          'radial-gradient(circle at 20% 30%, rgba(157, 78, 221, 0.15), transparent 40%), radial-gradient(circle at 80% 70%, rgba(0, 240, 255, 0.12), transparent 45%), radial-gradient(circle at 50% 50%, rgba(255, 0, 127, 0.08), transparent 50%), linear-gradient(180deg, #020006 0%, #050212 50%, #020008 100%)',
        aurora:
          'radial-gradient(circle at 14% 16%, rgba(88, 188, 255, 0.18), transparent 22%), radial-gradient(circle at 82% 18%, rgba(93, 255, 217, 0.16), transparent 24%), linear-gradient(140deg, #04101a 0%, #071826 36%, #09111c 100%)',
      },
    },
  },
  plugins: [],
};

export default config;
