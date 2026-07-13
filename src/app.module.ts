import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { validateConfiguration } from './config/configuration';
import { HealthController } from './health.controller';
import { GiteaModule } from './sources/gitea/gitea.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      cache: true,
      isGlobal: true,
      validate: validateConfiguration,
    }),
    GiteaModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
