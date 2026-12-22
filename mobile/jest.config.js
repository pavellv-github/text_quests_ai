/**
 * Минимальная jest-конфигурация для mobile.
 *
 * Намеренно НЕ используем `jest-expo`/RN-preset — они нужны только для рендер-тестов
 * компонентов (@testing-library/react-native). Пока покрываем только чистую TS-логику
 * (например ApiError в src/entities/quest/api.ts), которая не зависит от react-native рантайма,
 * поэтому обычного ts-jest в node-окружении достаточно и он не тянет тяжёлые RN-моки.
 *
 * Если позже понадобятся тесты компонентов/экранов — здесь нужно будет подключить
 * `jest-expo` как preset и @testing-library/react-native.
 */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/*.spec.ts'],
  moduleNameMapper: {
    // Отражает "paths": { "@/*": ["./*"] } из tsconfig.json
    '^@/(.*)$': '<rootDir>/$1',
    // expo-constants — ESM, jest в node-окружении его не парсит; подменяем стабом
    '^expo-constants$': '<rootDir>/test/stubs/expo-constants.ts',
    // expo-crypto и AsyncStorage тянутся через src/shared/api/device.ts (deviceId) — те же ESM-проблемы
    '^expo-crypto$': '<rootDir>/test/stubs/expo-crypto.ts',
    '^@react-native-async-storage/async-storage$': '<rootDir>/test/stubs/async-storage.ts',
  },
};
