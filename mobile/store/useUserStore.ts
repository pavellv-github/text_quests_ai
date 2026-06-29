import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/constants';

interface UserState {
  userName: string | null;
  isOnboardingDone: boolean;
  isHydrated: boolean;         // false пока не прочитали AsyncStorage
  setUserName: (name: string) => Promise<void>;
  hydrate: () => Promise<void>; // вызывается один раз при старте в _layout.tsx
}

export const useUserStore = create<UserState>((set) => ({
  userName: null,
  isOnboardingDone: false,
  isHydrated: false,

  // Читаем имя из AsyncStorage при старте приложения
  hydrate: async () => {
    const name = await AsyncStorage.getItem(STORAGE_KEYS.USER_NAME);
    set({
      userName: name,
      isOnboardingDone: !!name,
      isHydrated: true,
    });
  },

  // Сохраняем имя и обновляем state
  setUserName: async (name: string) => {
    await AsyncStorage.setItem(STORAGE_KEYS.USER_NAME, name);
    set({ userName: name, isOnboardingDone: true });
  },
}));
