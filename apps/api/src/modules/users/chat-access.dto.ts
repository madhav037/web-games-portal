import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type { ChatAccessState } from './chat-access.service.js';

const chatAccessStates: ChatAccessState[] = ['ok', 'paused', 'removed'];

@ApiSchema({ name: 'ChatAccess' })
export class ChatAccessDto {
  @ApiProperty({ enum: chatAccessStates, enumName: 'ChatAccessState' })
  state!: ChatAccessState;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'When a pause ends; null unless paused',
  })
  until!: Date | null;
}
