import { Module } from '@nestjs/common';
import { GameEngineService } from './game-engine.service';
import { OpenAiModule } from '../openai/openai.module';
import { PromptBuilderModule } from '../prompt-builder/prompt-builder.module';

@Module({
  imports: [OpenAiModule, PromptBuilderModule],
  providers: [GameEngineService],
  exports: [GameEngineService],
})
export class GameEngineModule {}
