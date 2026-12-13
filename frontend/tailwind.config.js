/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAF9F4',
        surface: '#FFFFFF',
        'surface-muted': '#F2F1EB',
        'surface-soft': '#F6F5EF',
        navy: {
          DEFAULT: '#202235',
          deep: '#1A1B2D',
          hover: '#2B2E45',
        },
        accent: {
          DEFAULT: '#DEF38E',
          hover: '#D2EC76',
        },
        sage: {
          DEFAULT: '#EAF0D9',
          tint: '#F7F8EE',
          border: '#DCE4C8',
          text: '#3B5035',
        },
        brand: {
          DEFAULT: '#202235',
          hover: '#161828',
          tint: '#EAF0D9',
          blush: '#DEF38E',
        },
        ink: {
          DEFAULT: '#202235',
          body: '#454759',
          secondary: '#5B5D6E',
          muted: '#636577',
        },
        border: {
          subtle: '#E6E4DC',
          dashed: '#BFC6AC',
        },
        status: {
          'available-bg': '#EAF0D9',
          'available-text': '#3B5035',
          'sold-bg': '#FDE8E8',
          'sold-text': '#B42318',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '16px',
        panel: '18px',
        hero: '22px',
        control: '10px',
      },
      boxShadow: {
        card: '0 2px 10px -2px rgba(32, 34, 53, 0.04)',
        'card-hover': '0 10px 26px -4px rgba(32, 34, 53, 0.09)',
      },
    },
  },
  plugins: [],
};
