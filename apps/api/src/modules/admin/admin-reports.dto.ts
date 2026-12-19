import { ApiProperty, ApiPropertyOptional, ApiSchema, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';
import { AdminGameDto } from '../catalog/admin-game.dto.js';
import { type ChatReportReasonKey, chatReportReasonKeys } from '../reports/chat-report-reasons.js';
import { type ReportReasonKey, reportReasonKeys } from '../reports/report-reasons.js';

export class ListAdminReportsQuery {
  @ApiPropertyOptional({ description: '`meta.nextCursor` from the previous page' })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 100, default: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;
}

@ApiSchema({ name: 'OpenReportCount' })
export class OpenReportCountDto {
  @ApiProperty({ enum: reportReasonKeys, enumName: 'ReportReasonKey' })
  reason!: ReportReasonKey;

  @ApiProperty({ type: 'integer', minimum: 1 })
  count!: number;
}

@ApiSchema({ name: 'AdminReportedGame' })
export class AdminReportedGameDto extends PickType(AdminGameDto, [
  'slug',
  'title',
  'thumbnailUrl',
  'thumbnailSrcSet',
  'status',
  'hiddenReason',
] as const) {
  @ApiProperty({
    type: [OpenReportCountDto],
    description: 'Open reports per reason, in the order the report form lists them',
  })
  openReports!: OpenReportCountDto[];

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'When the newest open report arrived',
  })
  newestAt!: Date;
}

@ApiSchema({ name: 'AdminReportQueue' })
export class AdminReportQueue {
  @ApiProperty({ type: [AdminReportedGameDto] })
  data!: AdminReportedGameDto[];

  @ApiProperty()
  meta!: PageMeta;
}

@ApiSchema({ name: 'ResolvedReports' })
export class ResolvedReportsDto {
  @ApiProperty({ type: 'integer', description: 'How many open reports this call resolved' })
  resolved!: number;
}

@ApiSchema({ name: 'ResolvedReportsResponse' })
export class ResolvedReportsResponse {
  @ApiProperty()
  data!: ResolvedReportsDto;
}

export class AdminMemberParams {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all')
  memberId!: string;
}

@ApiSchema({ name: 'OpenChatReportCount' })
export class OpenChatReportCountDto {
  @ApiProperty({ enum: chatReportReasonKeys, enumName: 'ChatReportReasonKey' })
  reason!: ChatReportReasonKey;

  @ApiProperty({ type: 'integer', minimum: 1 })
  count!: number;
}

@ApiSchema({ name: 'AdminReportedAccount' })
export class AdminReportedAccountDto {
  @ApiProperty({ format: 'uuid' })
  memberId!: string;

  @ApiProperty({ type: String, nullable: true, description: 'The current chat name' })
  chatName!: string | null;

  @ApiProperty({
    type: [OpenChatReportCountDto],
    description: 'Open reports per reason, in the order the report view lists them',
  })
  openReports!: OpenChatReportCountDto[];

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'When the newest open report arrived',
  })
  newestAt!: Date;
}

@ApiSchema({ name: 'AdminChatReportQueue' })
export class AdminChatReportQueue {
  @ApiProperty({ type: [AdminReportedAccountDto] })
  data!: AdminReportedAccountDto[];

  @ApiProperty()
  meta!: PageMeta;
}

@ApiSchema({ name: 'ChatReportEvidence' })
export class ChatReportEvidenceDto {
  @ApiProperty({ format: 'uuid' })
  messageId!: string;

  @ApiProperty({ format: 'uuid' })
  memberId!: string;

  @ApiProperty({ description: 'The chat name when the report was made' })
  chatName!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ format: 'date-time' })
  sentAt!: string;

  @ApiProperty({ description: 'This is the reported message' })
  reported!: boolean;
}

@ApiSchema({ name: 'AdminChatReport' })
export class AdminChatReportDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: chatReportReasonKeys, enumName: 'ChatReportReasonKey' })
  reason!: ChatReportReasonKey;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, nullable: true, description: 'Null once the room is deleted' })
  roomCode!: string | null;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Null for a report about the member rather than one message',
  })
  messageId!: string | null;

  @ApiProperty({
    type: [ChatReportEvidenceDto],
    description: 'Up to 20 messages of the room, oldest first, ending at the reported one',
  })
  evidence!: ChatReportEvidenceDto[];
}

@ApiSchema({ name: 'AdminAccountChatReports' })
export class AdminAccountChatReportsDto {
  @ApiProperty({ format: 'uuid' })
  memberId!: string;

  @ApiProperty({ type: String, nullable: true, description: 'The current chat name' })
  chatName!: string | null;

  @ApiProperty({ type: [AdminChatReportDto], description: 'Open reports, newest first' })
  reports!: AdminChatReportDto[];
}

@ApiSchema({ name: 'AdminAccountChatReportsResponse' })
export class AdminAccountChatReportsResponse {
  @ApiProperty()
  data!: AdminAccountChatReportsDto;
}
