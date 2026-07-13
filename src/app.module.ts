import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { validateConfiguration } from './config/configuration';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      cache: true,
      isGlobal: true,
      validate: validateConfiguration,
    }),
  ],
  controllers: [HealthController],
})
export class AppModule {}
