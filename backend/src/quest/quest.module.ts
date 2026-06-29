import { Module } from '@nestjs/common';
import { QuestController } from './quest.controller';
import { QuestService } from './quest.service';
import { GameEngineModule } from '../game-engine/game-engine.module';

@Module({
  imports: [GameEngineModule],
  controllers: [QuestController],
  providers: [QuestService],
})
export class QuestModule {}
