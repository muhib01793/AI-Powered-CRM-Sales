import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp, setupSwagger } from './app.setup';

async function bootstrap() {
  // Refuse to start with a missing or weak signing key.
  const secret = process.env.JWT_SECRET ?? '';
  if (secret.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters. See backend/.env.example.');
  }

  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  configureApp(app);
  setupSwagger(app);

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`AI-CRM API listening on http://localhost:${port}/api (docs: /api/docs)`);
}

bootstrap();
