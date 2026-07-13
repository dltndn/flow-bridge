import { Module } from '@nestjs/common';

import { FlowClient } from './flow.client';

@Module({
  providers: [FlowClient],
  exports: [FlowClient],
})
export class FlowModule {}
