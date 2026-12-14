/** @type {import('tailwindcss').Config} */
// Design tokens. Every colour reads a CSS variable from index.css, so light and dark flip in one place.
// - slate/gray: warm neutrals (text, borders, quiet surfaces)
// - brand: plum, the trust colour (primary actions, links, selection)
// - peach: apricot, the warm accent (pet avatars, highlights, care tiles)
// - canvas/surface/raised: page, card and inset backgrounds
// The `fade-in` keyframe and animation are used by the intro screen and must not change (scripts/check.ts).
const v = name => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (prefix, keys) => Object.fromEntries(keys.map(k => [k, v(`${prefix}-${k}`)]));
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const neutral = scale('n', STEPS);

export default {
  content: ['./index.html', './*.tsx', './components/**/*.tsx'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Atkinson Hyperlegible Next Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['"Bricolage Grotesque Variable"', '"Atkinson Hyperlegible Next Variable"', 'system-ui', 'sans-serif'],
      },
      colors: {
        slate: neutral,
        gray: neutral,
        canvas: v('canvas'),
        surface: v('surface'),
        raised: v('raised'),
        brand: scale('brand', STEPS),
        peach: scale('peach', STEPS.slice(0, 8)),
      },
      boxShadow: {
        soft: '0 1px 2px rgb(var(--shadow) / 0.05)',
        lift: '0 2px 6px -1px rgb(var(--shadow) / 0.08), 0 16px 32px -12px rgb(var(--shadow) / 0.22)',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.23, 1, 0.32, 1)',
        drawer: 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        page: { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'none' } },
        rise: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        grow: { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        'fade-out': { from: { opacity: '1' }, to: { opacity: '0' } },
        sink: { from: { opacity: '1', transform: 'none' }, to: { opacity: '0', transform: 'translateY(8px)' } },
        'pop-in': { from: { opacity: '0', transform: 'scale(.96)' }, to: { opacity: '1', transform: 'none' } },
        'sheet-in': { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } },
        'toast-in': { from: { opacity: '0', transform: 'translateY(12px) scale(.98)' }, to: { opacity: '1', transform: 'none' } },
        'toast-out': { from: { opacity: '1', transform: 'none' }, to: { opacity: '0', transform: 'translateY(8px) scale(.98)' } },
      },
      animation: {
        'fade-in': 'fade-in 0.4s ease-out both',
        page: 'page 0.2s cubic-bezier(0.23, 1, 0.32, 1) both',
        rise: 'rise 0.25s cubic-bezier(0.23, 1, 0.32, 1) both',
        grow: 'grow 0.6s cubic-bezier(.2,.8,.2,1) both',
        'fade-out': 'fade-out 0.16s ease-out both',
        sink: 'sink 0.16s ease-out both',
        'pop-in': 'pop-in 0.18s cubic-bezier(0.23, 1, 0.32, 1) both',
        'sheet-in': 'sheet-in 0.32s cubic-bezier(0.32, 0.72, 0, 1) both',
        'toast-in': 'toast-in 0.24s cubic-bezier(0.23, 1, 0.32, 1) both',
        'toast-out': 'toast-out 0.16s ease-out both',
      },
    },
  },
  plugins: [],
};
