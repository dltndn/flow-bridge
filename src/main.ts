import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { AppConfiguration } from './config/configuration';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableShutdownHooks();
  const configuration = app.get(ConfigService<AppConfiguration, true>);

  await app.listen(configuration.get('port', { infer: true }));
}

void bootstrap();
