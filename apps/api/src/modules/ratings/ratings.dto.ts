import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsString, Matches } from 'class-validator';
import { slugPattern } from '../catalog/tag.dto.js';

export const ratingValues = [1, -1] as const;
export type RatingValue = (typeof ratingValues)[number];
export const guestRatingsKept = 100;

@ApiSchema({ name: 'RateGame' })
export class RateGameBody {
  @ApiProperty({ enum: ratingValues, description: '1 is a Like, -1 a Dislike' })
  @IsIn(ratingValues)
  value!: RatingValue;
}

export class OwnRatingsQuery {
  @ApiProperty({
    type: String,
    description: 'Comma-separated slugs of the Games on screen, at most 48',
    example: 'golf-orbit,master-chess',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.split(',') : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(48)
  @Matches(slugPattern, { each: true })
  slugs!: string[];
}

@ApiSchema({ name: 'OwnRating' })
export class OwnRatingDto {
  @ApiProperty()
  @IsString()
  @Matches(slugPattern)
  slug!: string;

  @ApiProperty({ enum: ratingValues, description: '1 is a Like, -1 a Dislike' })
  @IsIn(ratingValues)
  value!: RatingValue;
}

@ApiSchema({ name: 'OwnRatingList' })
export class OwnRatingList {
  @ApiProperty({ type: [OwnRatingDto] })
  data!: OwnRatingDto[];
}
