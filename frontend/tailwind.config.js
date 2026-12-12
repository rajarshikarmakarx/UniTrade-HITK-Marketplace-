/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAF4F2',
        surface: '#FFFFFF',
        'surface-muted': '#EFE6E3',
        'surface-soft': '#FBF7F5',
        brand: {
          DEFAULT: '#731420',
          hover: '#580D17',
          tint: '#F5E4E6',
          blush: '#F2D5D8',
        },
        ink: {
          DEFAULT: '#23191A',
          body: '#4A3B3D',
          secondary: '#6E5D5F',
          muted: '#9E8E90',
        },
        border: {
          subtle: '#E8DDD9',
          dashed: '#D8C9C6',
        },
        status: {
          'available-bg': '#DCECE0',
          'available-text': '#22633D',
          'sold-bg': '#F7E4E6',
          'sold-text': '#9E2A35',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        script: ['"Caveat"', 'cursive'],
      },
      borderRadius: {
        card: '16px',
        panel: '20px',
        hero: '24px',
        control: '10px',
      },
      boxShadow: {
        card: '0 4px 20px -2px rgba(35, 25, 26, 0.04)',
        'card-hover': '0 10px 25px -4px rgba(122, 28, 36, 0.08)',
      },
    },
  },
  plugins: [],
};
