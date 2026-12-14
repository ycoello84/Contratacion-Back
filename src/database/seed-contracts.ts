import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { DatabaseSeederService } from '../modules/contracting/seeds/database-seeder.service.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const seeder = app.get(DatabaseSeederService);
    await seeder.run();
  } finally {
    await app.close();
  }
}

bootstrap().catch((error: unknown) => {
  console.error('Error al ejecutar el seed de contratos:', error);
  process.exitCode = 1;
});
