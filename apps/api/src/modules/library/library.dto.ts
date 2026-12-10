import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsString, Matches } from 'class-validator';
import { GameDto } from '../catalog/game.dto.js';
import { slugPattern } from '../catalog/tag.dto.js';

@ApiSchema({ name: 'Library' })
export class LibraryDto {
  @ApiProperty({
    type: [GameDto],
    description: 'Favorites, newest first; Hidden Games are left out',
  })
  favorites!: GameDto[];

  @ApiProperty({
    type: [GameDto],
    description: 'The newest 24 Games played, newest first; Hidden Games are left out',
  })
  recentlyPlayed!: GameDto[];
}

@ApiSchema({ name: 'MergeLibrary' })
export class MergeLibraryBody {
  @ApiProperty({
    type: [String],
    maxItems: 24,
    description:
      "The device's Recently played slugs, newest first. Unknown or Hidden slugs are skipped",
  })
  @IsArray()
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @Matches(slugPattern, { each: true })
  recentlyPlayed!: string[];
}

@ApiSchema({ name: 'LibraryResponse' })
export class LibraryResponse {
  @ApiProperty()
  data!: LibraryDto;
}
