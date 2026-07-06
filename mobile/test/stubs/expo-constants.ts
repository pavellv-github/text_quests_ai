/**
 * Стаб expo-constants для jest.
 *
 * Реальный пакет — ESM и тянет expo-modules-core, который jest в node-окружении
 * не парсит (мы сознательно не используем preset jest-expo — см. jest.config.js).
 * Тестам достаточно формы Constants.expoConfig.hostUri, из которой
 * constants/index.ts вычисляет API_BASE_URL.
 */
export default {
  expoConfig: { hostUri: 'localhost:8081' },
};
