import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { FlowModule } from '../flow/flow.module';
import { BridgeService } from './bridge.service';
import { ThreadStore } from './thread-store';

@Module({
  imports: [FlowModule],
  providers: [
    BridgeService,
    {
      provide: ThreadStore,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new ThreadStore(config.getOrThrow<string>('dbPath')),
    },
  ],
  exports: [BridgeService, ThreadStore],
})
export class BridgeModule {}
