import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';

/** Имя заголовка, в котором клиент передаёт идентификатор устройства. */
export const DEVICE_ID_HEADER = 'x-device-id';

/**
 * Допустимый формат deviceId: uuid или похожая строка.
 * Ограничиваем алфавит и длину, чтобы мусор из заголовка
 * не попадал в БД и в ключи лимитов.
 */
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/** Минимальный тип запроса — без зависимости от @types/express. */
interface RequestLike {
  headers: Record<string, string | string[] | undefined>;
}

/**
 * Извлекает и валидирует deviceId из заголовка запроса.
 * Вынесена из декоратора отдельной функцией — декораторы NestJS
 * неудобно тестировать напрямую, а чистую функцию — легко.
 *
 * @throws BadRequestException если заголовок отсутствует или невалиден
 */
export function extractDeviceId(req: RequestLike): string {
  const raw = req.headers[DEVICE_ID_HEADER];
  const deviceId = Array.isArray(raw) ? raw[0] : raw;

  if (!deviceId || !DEVICE_ID_PATTERN.test(deviceId)) {
    throw new BadRequestException({
      message: `Отсутствует или некорректен заголовок ${DEVICE_ID_HEADER}. Обновите приложение.`,
      code: 'DEVICE_ID_REQUIRED',
    });
  }
  return deviceId;
}

/**
 * @DeviceId() — параметр-декоратор для контроллеров.
 *
 * Анонимная идентификация устройства вместо полноценной авторизации:
 * клиент один раз генерирует uuid, хранит его локально и шлёт в каждом
 * запросе. Сервер использует его для изоляции данных («мои истории»)
 * и per-device лимитов токенов.
 *
 * Это НЕ security-механизм (заголовок можно подделать), но для закрытого
 * бета-теста достаточно; полноценный auth — следующий этап.
 */
export const DeviceId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string =>
    extractDeviceId(ctx.switchToHttp().getRequest<RequestLike>()),
);
