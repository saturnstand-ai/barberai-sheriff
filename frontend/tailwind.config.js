/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Sheriff Barbershop - чёрно-белая тема с золотым акцентом
        sheriff: {
          // Основные цвета
          bg: '#0a0a0a',
          'bg-elevated': '#141414',
          'bg-input': '#1a1a1a',
          card: '#141414',
          
          // Акценты - золото
          accent: '#d4af37',
          'accent-soft': '#b8962f',
          gold: '#d4af37',
          
          // Текст
          text: '#ffffff',
          'text-secondary': '#a0a0a0',
          muted: '#666666',
          
          // Границы
          border: 'rgba(255, 255, 255, 0.08)',
          'border-hover': 'rgba(255, 255, 255, 0.15)',
        },
        
        // Backward compatibility с barber-*
        barber: {
          bg: '#0a0a0a',
          card: '#141414',
          accent: '#d4af37',
          text: '#ffffff',
          muted: '#666666',
        }
      },
      fontFamily: {
        // Строгие премиальные шрифты
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        heading: ['Oswald', 'Bebas Neue', 'Impact', 'sans-serif'],
      },
      boxShadow: {
        'sheriff': '0 4px 20px rgba(0, 0, 0, 0.5)',
        'sheriff-lg': '0 8px 32px rgba(0, 0, 0, 0.6)',
        'sheriff-glow': '0 0 30px rgba(212, 175, 55, 0.15)',
        'gold-glow': '0 0 20px rgba(212, 175, 55, 0.3)',
      },
      borderRadius: {
        'sheriff': '16px',
        'sheriff-lg': '24px',
      },
      animation: {
        'pulse-gold': 'pulse-gold 2s ease-in-out infinite',
        'float': 'float 6s ease-in-out infinite',
      },
      keyframes: {
        'pulse-gold': {
          '0%, 100%': { boxShadow: '0 0 20px rgba(212, 175, 55, 0.2)' },
          '50%': { boxShadow: '0 0 40px rgba(212, 175, 55, 0.5)' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
    },
  },
  plugins: [],
}
