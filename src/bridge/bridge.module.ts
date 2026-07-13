import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ThreadStore } from './thread-store';

@Module({
  providers: [
    {
      provide: ThreadStore,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new ThreadStore(config.getOrThrow<string>('dbPath')),
    },
  ],
  exports: [ThreadStore],
})
export class BridgeModule {}
