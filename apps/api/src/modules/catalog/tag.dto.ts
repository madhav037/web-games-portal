import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';

@ApiSchema({ name: 'TagName' })
export class TagNameDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty()
  name!: string;
}

@ApiSchema({ name: 'Tag' })
export class TagDto extends TagNameDto {
  @ApiProperty({ type: 'integer', description: 'Active Games with this Tag' })
  gameCount!: number;
}

@ApiSchema({ name: 'TagResponse' })
export class TagResponse {
  @ApiProperty()
  data!: TagDto;
}

@ApiSchema({ name: 'TagList' })
export class TagList {
  @ApiProperty({ type: [TagDto] })
  data!: TagDto[];

  @ApiProperty()
  meta!: PageMeta;
}

export class ListTagsQuery {
  @ApiPropertyOptional({ description: '`meta.nextCursor` from the previous page' })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 500, default: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit: number = 100;
}
