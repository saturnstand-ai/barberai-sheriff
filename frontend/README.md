# 🎨 BarberAI Mini App - Frontend

React + TypeScript фронтенд для Telegram Mini App

## 🚀 Быстрый старт

```bash
# Установка зависимостей
npm install

# Запуск dev сервера
npm run dev

# Сборка для продакшена
npm run build

# Preview продакшен сборки
npm run preview
```

## 📁 Структура проекта

```
frontend/
├── src/
│   ├── api/              # API клиент
│   │   └── client.ts     # Axios wrapper для backend
│   ├── components/       # Переиспользуемые компоненты
│   │   ├── Loader.tsx
│   │   ├── StyleCard.tsx
│   │   ├── PhotoUploader.tsx
│   │   ├── ResultComparison.tsx
│   │   └── UserProfile.tsx
│   ├── pages/            # Страницы
│   │   └── HairstyleStudio.tsx
│   ├── types/            # TypeScript типы
│   │   └── index.ts
│   ├── utils/            # Утилиты
│   │   └── telegram.ts   # Telegram SDK helpers
│   ├── App.tsx           # Главный компонент
│   ├── main.tsx          # Entry point
│   └── index.css         # Global styles + Tailwind
├── public/               # Статические файлы
├── index.html            # HTML template
├── vite.config.ts        # Vite конфигурация
├── tailwind.config.js    # Tailwind конфигурация
└── package.json
```

## 🛠️ Технологии

- **React 18** - UI библиотека
- **TypeScript** - типизация
- **Vite** - сборщик и dev server
- **TailwindCSS** - утилитарный CSS
- **Axios** - HTTP клиент
- **React Hot Toast** - уведомления
- **Telegram WebApp SDK** - интеграция с Telegram

## 🎨 Дизайн система

### Цвета (Tailwind)

```js
colors: {
  barber: {
    bg: '#0a0a0a',      // Основной фон
    card: '#1a1a1a',    // Карточки
    accent: '#d4af37',  // Акцентный цвет (золотой)
    text: '#e5e5e5',    // Основной текст
    muted: '#999999',   // Приглушённый текст
  }
}
```

### Компоненты

#### Button Classes
- `.btn-primary` - Основная кнопка (золотая)
- `.btn-secondary` - Вторичная кнопка (с обводкой)

#### Card Class
- `.card` - Карточка с тенью и скруглением

### Анимации
- `.fade-in` - Появление элемента
- `.animate-spin` - Вращение (loader)

## 🔌 API Integration

Backend API проксируется через Vite:

```typescript
// vite.config.ts
server: {
  proxy: {
    '/api': {
      target: 'http://localhost:8000',
      changeOrigin: true,
    }
  }
}
```

В продакшене используйте переменную окружения:

```bash
# .env.production
VITE_API_URL=https://your-backend.com/api
```

## 📱 Telegram Mini App

### Инициализация

```typescript
import { initTelegramWebApp, getTelegramUser } from './utils/telegram';

// Инициализировать при монтировании App
useEffect(() => {
  initTelegramWebApp();
  const user = getTelegramUser();
}, []);
```

### Haptic Feedback

```typescript
import { hapticFeedback, notificationFeedback } from './utils/telegram';

// При клике
hapticFeedback('medium');

// При успехе/ошибке
notificationFeedback('success');
notificationFeedback('error');
```

### Main Button

```typescript
import { showMainButton, hideMainButton } from './utils/telegram';

showMainButton('Примерить', () => {
  // Action
});

hideMainButton();
```

## 🧪 Разработка

### Локально (без Telegram)

```bash
npm run dev
```

Откроется http://localhost:3000 с mock данными пользователя.

### В Telegram (через ngrok)

```bash
# Terminal 1: Frontend
npm run dev

# Terminal 2: Ngrok tunnel
ngrok http 3000
```

Используйте ngrok URL в настройках бота (@BotFather).

## 🏗️ Сборка

```bash
# Production build
npm run build

# Результат в dist/
```

### Deploy на Vercel

```bash
vercel --prod
```

### Deploy на Netlify

```bash
netlify deploy --prod --dir=dist
```

## 📝 Environment Variables

```env
# .env
VITE_API_URL=/api  # URL backend API
```

В разработке используется proxy, в продакшене - полный URL.

## 🐛 Troubleshooting

### `Failed to fetch styles`
Убедитесь что backend запущен на localhost:8000

### `window.Telegram is undefined`
Откройте приложение через Telegram или проверьте `index.html`

### Build errors
```bash
rm -rf node_modules package-lock.json
npm install
npm run build
```

## 📄 License

MIT

