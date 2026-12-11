import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { type CategorySlug, categorySlugList } from '@wgp/db';
import { PageMeta } from '../../common/api-schemas.js';

@ApiSchema({ name: 'Category' })
export class CategoryDto {
  @ApiProperty({ enum: categorySlugList, enumName: 'CategorySlug' })
  slug!: CategorySlug;

  @ApiProperty()
  name!: string;
}

@ApiSchema({ name: 'CategorySummary' })
export class CategorySummaryDto extends CategoryDto {
  @ApiProperty({ type: 'integer', description: 'Active Games in this Category' })
  gameCount!: number;

  @ApiProperty({
    type: String,
    format: 'uri',
    nullable: true,
    description:
      'Square art (else the 16:9 art) of one of its active Games, preferring Games in fewest Categories',
  })
  thumbnailUrl!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'srcset of our Thumbnail copy of that art; null while it comes from the Feed',
  })
  thumbnailSrcSet!: string | null;
}

@ApiSchema({ name: 'CategoryList' })
export class CategoryList {
  @ApiProperty({ type: [CategorySummaryDto] })
  data!: CategorySummaryDto[];

  @ApiProperty()
  meta!: PageMeta;
}
