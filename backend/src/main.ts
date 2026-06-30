import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Единый формат ошибок { statusCode, code, message } для всего приложения.
  // Должен регистрироваться ДО ValidationPipe — иначе ошибки валидации
  // улетают в дефолтный NestJS-обработчик.
  app.useGlobalFilters(new AllExceptionsFilter());

  // Автоматическая валидация входящих DTO.
  // transform: true — преобразует строки в числа где нужно (например totalSteps).
  // whitelist: true — удаляет неизвестные поля из запроса.
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  // CORS нужен для мобильного клиента и локальной разработки через Expo.
  app.enableCors();

  // Swagger доступен только в разработке — не нужен в продакшене.
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('AI Quest API')
      .setDescription('Backend для текстовых квестов с ИИ-нарратором')
      .setVersion('1.0')
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`🚀 AI Quest backend запущен: http://localhost:${port}`);
  console.log(`📖 Swagger UI: http://localhost:${port}/api/docs`);
}

bootstrap();
