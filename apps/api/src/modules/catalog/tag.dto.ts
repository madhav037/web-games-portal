import { ApiProperty, ApiSchema } from '@nestjs/swagger';

@ApiSchema({ name: 'Tag' })
export class TagDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: 'integer', description: 'Active Games with this Tag' })
  gameCount!: number;
}

@ApiSchema({ name: 'TagResponse' })
export class TagResponse {
  @ApiProperty()
  data!: TagDto;
}
