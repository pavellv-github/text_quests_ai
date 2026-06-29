// Базовый URL backend API.
// В разработке: локальный адрес машины (не localhost — симулятор/устройство не увидит)
// В продакшене: заменить на реальный URL
export const API_BASE_URL = 'http://localhost:3000';

// Жанры квестов
export const GENRES = [
  'Фэнтези',
  'Ужасы',
  'Детектив',
  'Научная фантастика',
  'Приключения',
  'Постапокалипсис',
  'Спорт',
  'Историческое фэнтези',
  'Мистика',
  'Случайный',
] as const;

// Размеры истории (количество развилок)
export const STORY_SIZES = [20, 50, 100, 200, 300] as const;

// Уровни сложности
export const DIFFICULTIES = ['Лёгкая', 'Средняя', 'Сложная'] as const;

// Ключи для хранилища MMKV
export const STORAGE_KEYS = {
  USER_NAME: 'user_name',
  COMPLETED_QUESTS: 'completed_quests', // локальный кеш завершённых квестов
} as const;

// Цветовая палитра — минималистичная (белый фон, чёрный текст)
export const COLORS = {
  background: '#ffffff',
  text: '#000000',
  textSecondary: '#666666',
  border: '#e0e0e0',
  buttonBg: '#000000',
  buttonText: '#ffffff',
  buttonSecondaryBg: '#f0f0f0',
  buttonSecondaryText: '#000000',
  loadingBg: '#f5f5f5',
} as const;

// Типографика
export const FONTS = {
  title: 28,
  heading: 22,
  body: 16,
  caption: 13,
  button: 16,
} as const;
