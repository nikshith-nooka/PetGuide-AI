/** @type {import('tailwindcss').Config} */
import plugin from 'tailwindcss/plugin.js';

// Ledger theme, orange accent. Every colour reads a CSS variable that this file writes for light (:root and
// .theme-light, which pins light inside dark mode: printed poster, toasts) and dark (.dark). The dark scales run the
// other way (50 is darkest), so `bg-brand-600 text-white` is an orange button with light text in light mode and dark
// text in dark mode. The old names stay: slate/gray = neutral (--n-*), brand and peach = the one orange accent,
// sky/violet = accent too, red = danger, green = ok, amber = warn, white = card surface.
// The intro keeps its own neutrals and typeface (.light-scope in index.css, frozen).
// scripts/check.ts checks the text and fill pairs the screens use against WCAG AA in both modes.
// The `fade-in` keyframe and animation are used by the intro screen and must not change (scripts/check.ts).
const S = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
export const PALETTE = {
  light: {
    n: ['#F7F7F5', '#EFEFEC', '#E3E4E1', '#C9CBC7', '#636873', '#585D67', '#4A4F59', '#353941', '#23262C', '#16181D', '#0E0F12'],
    accent: ['#FDF1E8', '#FADDC8', '#F4BC95', '#EC965F', '#C8642A', '#B4520E', '#B4520E', '#94430B', '#763609', '#5A2907', '#361904'],
    red: ['#FCE9E6', '#F9D5CF', '#F2B1A7', '#E8877A', '#C8402F', '#B42318', '#B42318', '#96190F', '#7A150D', '#5E110B', '#3A0A06'],
    green: ['#E8F4E9', '#D1EAD3', '#A7D6AB', '#72BC78', '#3D8F44', '#2E7D32', '#2E7D32', '#23652A', '#1C5021', '#153D19', '#0B220E'],
    amber: ['#FDF5E2', '#FAE9C0', '#F4D488', '#EABA4D', '#B8780A', '#9A5B00', '#8A5200', '#734405', '#5E3807', '#482B07', '#2B1903'],
    canvas: '#F7F7F5', surface: '#FFFFFF', raised: '#EFEFEC', shadow: '#16181D',
  },
  dark: {
    n: ['#111317', '#1E2127', '#2A2E35', '#3A3F47', '#959BA6', '#A0A5AF', '#A9AEB8', '#C4C8CF', '#DADCE0', '#ECEDEF', '#F6F6F7'],
    accent: ['#2A1A0E', '#3A2312', '#553218', '#7C4720', '#E07A35', '#F08942', '#F08942', '#F4A26A', '#F7BC93', '#FAD6BD', '#FDEDE2'],
    red: ['#401C18', '#4E221D', '#6A2E27', '#8F3E33', '#F07A6A', '#FF8A7A', '#FF8A7A', '#FFA396', '#FFC0B6', '#FFDCD6', '#FFEEEB'],
    green: ['#14261A', '#1A3322', '#22472D', '#2F6A3E', '#4FB466', '#59C25F', '#59C25F', '#7AD07F', '#A0DFA3', '#C7EEC9', '#E4F7E5'],
    amber: ['#2E2208', '#3B2C0B', '#553F0F', '#7A5A14', '#E0A52A', '#F2B84A', '#F2B84A', '#F6C970', '#F9DA9A', '#FCEBC6', '#FEF6E4'],
    canvas: '#111317', surface: '#181B20', raised: '#1E2127', shadow: '#000000',
  },
};
// Scale in PALETTE -> the CSS variable prefixes that carry it (index.css's intro block overrides --n-*).
const VARS = { n: ['n'], accent: ['brand', 'peach', 'sky', 'violet'], red: ['red'], green: ['green'], amber: ['amber'] };

const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(' ');
const vars = mode => {
  const p = PALETTE[mode];
  const out = { colorScheme: mode };
  for (const k of ['canvas', 'surface', 'raised', 'shadow']) out[`--${k}`] = channels(p[k]);
  for (const [scale, names] of Object.entries(VARS)) for (const n of names) p[scale].forEach((hex, i) => (out[`--${n}-${S[i]}`] = channels(hex)));
  return out;
};
const v = name => `rgb(var(--${name}) / <alpha-value>)`;
const scale = prefix => Object.fromEntries(S.map(k => [k, v(`${prefix}-${k}`)]));
const neutral = scale('n');

export default {
  content: ['./index.html', './*.tsx', './components/**/*.tsx'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans Variable"', '"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        display: ['"IBM Plex Sans Variable"', '"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        slate: neutral,
        gray: neutral,
        canvas: v('canvas'),
        surface: v('surface'),
        raised: v('raised'),
        white: v('surface'),
        brand: scale('brand'), peach: scale('peach'), sky: scale('sky'), violet: scale('violet'),
        red: scale('red'), green: scale('green'), amber: scale('amber'),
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
  plugins: [plugin(({ addBase }) => addBase({ ':root, .theme-light': vars('light'), '.dark': vars('dark'), '.dark .theme-light': vars('light') }))],
};
