import { BadRequestException } from '@nestjs/common';
import { extractDeviceId, DEVICE_ID_HEADER } from './device-id.decorator';

/**
 * Тестируем чистую функцию extractDeviceId, а не сам декоратор —
 * createParamDecorator неудобно вызывать вне HTTP-контекста NestJS.
 */
describe('extractDeviceId', () => {
  const req = (value?: string | string[]) => ({ headers: { [DEVICE_ID_HEADER]: value } });

  it('возвращает валидный uuid из заголовка', () => {
    const uuid = '123e4567-e89b-42d3-a456-426614174000';
    expect(extractDeviceId(req(uuid))).toBe(uuid);
  });

  it('берёт первое значение, если заголовок пришёл массивом', () => {
    expect(extractDeviceId(req(['device-0001', 'device-0002']))).toBe('device-0001');
  });

  it.each([
    [undefined, 'заголовок отсутствует'],
    ['', 'пустая строка'],
    ['short', 'короче 8 символов'],
    ['a'.repeat(65), 'длиннее 64 символов'],
    ['есть пробел и кириллица', 'недопустимые символы'],
    ['<script>alert(1)</script>', 'html-инъекция'],
  ])('бросает BadRequestException: %s (%s)', (value) => {
    expect(() => extractDeviceId(req(value as any))).toThrow(BadRequestException);
  });
});
