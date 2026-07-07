/**
 * Стаб @react-native-async-storage/async-storage для jest.
 * In-memory Map повторяет минимальный контракт: getItem/setItem/removeItem.
 */
const store = new Map<string, string>();

export default {
  getItem: async (key: string) => store.get(key) ?? null,
  setItem: async (key: string, value: string) => { store.set(key, value); },
  removeItem: async (key: string) => { store.delete(key); },
};
