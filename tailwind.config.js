/** @type {import('tailwindcss').Config} */
// Neutrals (slate/gray) read CSS variables so the whole app flips for dark mode without per-class `dark:` edits.
// `indigo` is remapped to the brand teal so every existing primary button/link picks it up.
const v = name => `rgb(var(--${name}) / <alpha-value>)`;
const neutral = Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map(k => [k, v(`n-${k}`)]));

export default {
  content: ['./index.html', './*.tsx', './components/**/*.tsx'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        slate: neutral,
        gray: neutral,
        canvas: v('canvas'),
        surface: v('surface'),
        indigo: {
          50: '#EEF7F6', 100: '#D5ECEA', 200: '#A9D8D4', 300: '#75BDB8', 400: '#3F9C97', 500: '#1A7D79',
          600: '#0E6A67', 700: '#0C5654', 800: '#0D4544', 900: '#0E3A39', 950: '#052222',
        },
        coral: {
          50: '#FFF1EC', 100: '#FFE0D6', 200: '#FFC0AD', 300: '#FF9B80', 400: '#F97C5C', 500: '#F0623F',
          600: '#DB4C2A', 700: '#B53B1F',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgb(var(--shadow) / 0.06), 0 4px 12px -2px rgb(var(--shadow) / 0.08)',
        lift: '0 2px 4px rgb(var(--shadow) / 0.06), 0 12px 28px -6px rgb(var(--shadow) / 0.16)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        page: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        rise: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        grow: { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        'fade-out': { from: { opacity: '1' }, to: { opacity: '0' } },
        sink: { from: { opacity: '1', transform: 'none' }, to: { opacity: '0', transform: 'translateY(8px)' } },
        'pop-in': { from: { opacity: '0', transform: 'scale(.96)' }, to: { opacity: '1', transform: 'none' } },
        'toast-in': { from: { opacity: '0', transform: 'translateY(12px) scale(.98)' }, to: { opacity: '1', transform: 'none' } },
        'toast-out': { from: { opacity: '1', transform: 'none' }, to: { opacity: '0', transform: 'translateX(24px)' } },
      },
      animation: {
        'fade-in': 'fade-in 0.4s ease-out both',
        page: 'page 0.22s ease-out both',
        rise: 'rise 0.25s ease-out both',
        grow: 'grow 0.6s cubic-bezier(.2,.8,.2,1) both',
        'fade-out': 'fade-out 0.18s ease-in both',
        sink: 'sink 0.18s ease-in both',
        'pop-in': 'pop-in 0.2s cubic-bezier(.2,.8,.2,1) both',
        'toast-in': 'toast-in 0.22s cubic-bezier(.2,.8,.2,1) both',
        'toast-out': 'toast-out 0.18s ease-in both',
      },
    },
  },
  plugins: [],
};
