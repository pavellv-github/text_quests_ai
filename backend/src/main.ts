import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Глобальная валидация DTO
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  // CORS для мобильного клиента
  app.enableCors();

  // Swagger для отладки API
  const config = new DocumentBuilder()
    .setTitle('AI Quest API')
    .setDescription('Backend API для текстовых квестов с ИИ')
    .setVersion('1.0')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`🚀 AI Quest backend запущен на порту ${port}`);
}

bootstrap();
