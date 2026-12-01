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

@ApiSchema({ name: 'CategoryList' })
export class CategoryList {
  @ApiProperty({ type: [CategoryDto] })
  data!: CategoryDto[];

  @ApiProperty()
  meta!: PageMeta;
}
