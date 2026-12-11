import { ApiProperty, ApiPropertyOptional, ApiSchema, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';
import { AdminGameDto } from '../catalog/admin-game.dto.js';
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
