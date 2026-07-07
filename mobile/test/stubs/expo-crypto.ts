/**
 * Стаб expo-crypto для jest (реальный пакет — ESM, node-окружение его не парсит).
 * Тестам нужен только randomUUID — форма uuid v4 без криптостойкости достаточна.
 */
export function randomUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
