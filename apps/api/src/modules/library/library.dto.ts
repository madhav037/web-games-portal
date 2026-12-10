import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { GameDto } from '../catalog/game.dto.js';

@ApiSchema({ name: 'Library' })
export class LibraryDto {
  @ApiProperty({
    type: [GameDto],
    description: 'Favorites, newest first; Hidden Games are left out',
  })
  favorites!: GameDto[];
}

@ApiSchema({ name: 'LibraryResponse' })
export class LibraryResponse {
  @ApiProperty()
  data!: LibraryDto;
}
