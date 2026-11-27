import type {Config} from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAF7F2',
        parchment: '#F3EDE3',
        ivory: '#FFFDF9',
        stone: {
          line: '#E7DFD3',
          hover: '#D8CCBA',
          subtle: '#EFE9DF',
        },
        ink: {
          DEFAULT: '#1F1B18',
          secondary: '#5C534A',
          muted: '#8C8277',
        },
        brand: {
          DEFAULT: '#C94B26',
          hover: '#AE3D1C',
          soft: '#FDEEE8',
          border: '#F6C8B8',
          deep: '#7D2A11',
        },
        sage: {
          DEFAULT: '#1E6F43',
          soft: '#E8F5EC',
          border: '#BDE2CA',
        },
        amberwarm: {
          DEFAULT: '#A15C07',
          soft: '#FEF5E4',
          border: '#F4D8A3',
        },
        slateinfo: {
          DEFAULT: '#2558A8',
          soft: '#EAF1FB',
          border: '#C2D7F5',
        },
        crimson: {
          DEFAULT: '#B42318',
          soft: '#FDECEB',
          border: '#F5C1BD',
        },
      },
      fontFamily: {
        sans: [
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Noto Sans SC"',
          '"Microsoft YaHei"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        serif: ['"Songti SC"', '"Noto Serif SC"', 'Georgia', 'serif'],
        mono: [
          'ui-monospace',
          '"SFMono-Regular"',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(31, 27, 24, 0.04), 0 4px 14px rgba(31, 27, 24, 0.03)',
        lift: '0 8px 24px rgba(31, 27, 24, 0.08), 0 2px 6px rgba(31, 27, 24, 0.04)',
        modal: '0 24px 60px rgba(31, 27, 24, 0.18), 0 6px 18px rgba(31, 27, 24, 0.08)',
      },
      borderRadius: {
        editorial: '16px',
      },
    },
  },
  plugins: [],
} satisfies Config;
