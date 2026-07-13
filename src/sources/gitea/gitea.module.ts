import { Module } from '@nestjs/common';

import { BridgeModule } from '../../bridge/bridge.module';
import { GiteaSignatureGuard } from './gitea-signature.guard';
import { GiteaTemplates } from './gitea-templates';
import { GiteaController } from './gitea.controller';

@Module({
  imports: [BridgeModule],
  controllers: [GiteaController],
  providers: [GiteaSignatureGuard, GiteaTemplates],
})
export class GiteaModule {}
