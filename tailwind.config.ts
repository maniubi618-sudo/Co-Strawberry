import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        field: {
          950: '#eef3f5',
          900: '#fbfaf7',
          800: '#ffffff',
          700: '#d8e0e7'
        },
        stage: {
          950: '#e7edf1',
          900: '#d8e0e7',
          800: '#bfc7ce',
          700: '#536f88'
        },
        leaf: {
          500: '#344e66',
          400: '#536f88',
          300: '#92a5b5'
        },
        berry: {
          500: '#b75a4b',
          400: '#c97466'
        },
        pollen: {
          400: '#c58a45'
        },
        skytech: {
          400: '#536f88'
        },
        cyanfield: {
          400: '#60a7ff'
        }
      },
      boxShadow: {
        panel: '0 12px 28px rgba(47, 57, 66, 0.13)',
        glow: '0 18px 46px rgba(47, 57, 66, 0.18)'
      },
      backgroundImage: {
        grid:
          'linear-gradient(rgba(83,111,136,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(83,111,136,0.045) 1px, transparent 1px)'
      }
    }
  },
  plugins: []
} satisfies Config;
