import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { BridgeModule } from './bridge/bridge.module';
import { validateConfiguration } from './config/configuration';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      cache: true,
      isGlobal: true,
      validate: validateConfiguration,
    }),
    BridgeModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
