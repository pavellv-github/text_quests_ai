import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { STORAGE_KEYS } from '@/src/shared/config';

/**
 * Анонимный идентификатор устройства.
 *
 * Заменяет авторизацию на этапе бета-теста: uuid генерируется один раз
 * при первом запуске, сохраняется в AsyncStorage и отправляется в каждом
 * запросе к API (заголовок x-device-id, см. entities/quest/api.ts).
 * По нему сервер изолирует «мои истории» и считает персональные лимиты.
 *
 * Кеш в переменной модуля — AsyncStorage читается один раз за запуск,
 * дальше все запросы получают id синхронно из памяти.
 */
let cachedDeviceId: string | null = null;

/** Промис инициализации — защита от гонки при параллельных первых запросах. */
let initPromise: Promise<string> | null = null;

export async function getDeviceId(): Promise<string> {
  // Быстрый путь: id уже в памяти
  if (cachedDeviceId) return cachedDeviceId;

  // Если инициализация уже идёт (два запроса стартовали одновременно) —
  // ждём её, а не создаём второй uuid
  if (!initPromise) {
    initPromise = (async (): Promise<string> => {
      const stored = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_ID);
      if (stored) {
        cachedDeviceId = stored;
        return stored;
      }
      // expo-crypto: криптостойкий uuid v4, работает и в Expo Go
      const fresh: string = Crypto.randomUUID();
      await AsyncStorage.setItem(STORAGE_KEYS.DEVICE_ID, fresh);
      cachedDeviceId = fresh;
      return fresh;
    })();
  }
  return initPromise;
}
