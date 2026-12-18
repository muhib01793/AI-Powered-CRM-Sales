import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AI_PROVIDER, OpenAiProvider } from './ai.provider';

@Module({
  controllers: [AiController],
  providers: [
    AiService,
    { provide: AI_PROVIDER, useFactory: () => new OpenAiProvider() },
  ],
  exports: [AiService],
})
export class AiModule {}
