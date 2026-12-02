import { ApiProperty, ApiSchema } from '@nestjs/swagger';

@ApiSchema({ name: 'CatalogSummary' })
export class CatalogSummaryDto {
  @ApiProperty({ type: 'integer', description: 'Active Games in the Catalog' })
  gameCount!: number;
}

@ApiSchema({ name: 'CatalogSummaryResponse' })
export class CatalogSummaryResponse {
  @ApiProperty()
  data!: CatalogSummaryDto;
}
