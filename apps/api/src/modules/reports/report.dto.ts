import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { type ChatReportReasonKey, chatReportReasonKeys } from './chat-report-reasons.js';
import { type ReportReasonKey, reportReasonKeys } from './report-reasons.js';

const reasonKeyProperty = { enum: reportReasonKeys, enumName: 'ReportReasonKey' } as const;

@ApiSchema({ name: 'CreateReport' })
export class CreateReportBody {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  gameSlug!: string;

  @ApiProperty(reasonKeyProperty)
  @IsIn(reportReasonKeys)
  reason!: ReportReasonKey;
}

@ApiSchema({ name: 'ReportReason' })
export class ReportReasonDto {
  @ApiProperty(reasonKeyProperty)
  key!: ReportReasonKey;

  @ApiProperty({ description: 'The text shown for this reason' })
  text!: string;
}

@ApiSchema({ name: 'ReportReasonListResponse' })
export class ReportReasonListResponse {
  @ApiProperty({ type: [ReportReasonDto] })
  data!: ReportReasonDto[];
}

@ApiSchema({ name: 'ChatReportReason' })
export class ChatReportReasonDto {
  @ApiProperty({ enum: chatReportReasonKeys, enumName: 'ChatReportReasonKey' })
  key!: ChatReportReasonKey;

  @ApiProperty({ description: 'The text shown for this reason' })
  text!: string;
}

@ApiSchema({ name: 'ChatReportReasonListResponse' })
export class ChatReportReasonListResponse {
  @ApiProperty({ type: [ChatReportReasonDto] })
  data!: ChatReportReasonDto[];
}
