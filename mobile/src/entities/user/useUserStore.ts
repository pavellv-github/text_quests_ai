import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/src/shared/config';

/**
 * Состояние пользователя — хранит имя и статус онбординга.
 *
 * ## Паттерн гидратации (hydration pattern)
 *
 * AsyncStorage — асинхронный: данные недоступны синхронно при старте.
 * Без `isHydrated` роутер может перенаправить пользователя на онбординг
 * до того, как имя будет прочитано из хранилища.
 *
 * Решение:
 * 1. `_layout.tsx` вызывает `hydrate()` один раз при монтировании
 * 2. Пока `isHydrated = false` — показываем лоадер вместо роутера
 * 3. После `hydrate()` ставим `isHydrated = true` — роутер рендерится
 *
 * Время гидратации: < 50 мс, пользователь обычно не замечает паузу.
 *
 * ## Почему не MMKV?
 * MMKV — синхронный и быстрый, но требует нативного модуля и несовместим с Expo Go.
 * AsyncStorage работает в managed workflow без нативной сборки.
 */
interface UserState {
  userName: string | null;
  isOnboardingDone: boolean;
  /** false пока не прочитали AsyncStorage — блокирует навигацию */
  isHydrated: boolean;
  setUserName: (name: string) => Promise<void>;
  /** Вызывается один раз при старте приложения в `_layout.tsx` */
  hydrate: () => Promise<void>;
}

export const useUserStore = create<UserState>((set) => ({
  userName: null,
  isOnboardingDone: false,
  isHydrated: false,

  // Читаем имя из AsyncStorage при старте приложения.
  // После чтения всегда ставим isHydrated = true — даже если имени нет.
  hydrate: async () => {
    const name = await AsyncStorage.getItem(STORAGE_KEYS.USER_NAME);
    set({
      userName: name,
      isOnboardingDone: !!name,
      isHydrated: true,
    });
  },

  // Сохраняем имя в AsyncStorage и обновляем стейт.
  // Await на setItem гарантирует: имя записано до перехода на quest-setup.
  setUserName: async (name: string) => {
    await AsyncStorage.setItem(STORAGE_KEYS.USER_NAME, name);
    set({ userName: name, isOnboardingDone: true });
  },
}));
