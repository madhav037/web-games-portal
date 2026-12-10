import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { type ChallengeLineKey, challengeLineKeys } from './challenge-lines.js';

const lineKeyProperty = { enum: challengeLineKeys, enumName: 'ChallengeLineKey' } as const;

@ApiSchema({ name: 'CreateChallenge' })
export class CreateChallengeBody {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  gameSlug!: string;

  @ApiProperty(lineKeyProperty)
  @IsIn(challengeLineKeys)
  messageKey!: ChallengeLineKey;
}

@ApiSchema({ name: 'CreatedChallenge' })
export class CreatedChallengeDto {
  @ApiProperty({ description: '8 lowercase characters without lookalikes' })
  code!: string;

  @ApiProperty({ format: 'uri', description: 'The Challenge link to share' })
  url!: string;

  @ApiProperty({ description: 'The preset line, to share with the link' })
  message!: string;
}

@ApiSchema({ name: 'Challenge' })
export class ChallengeDto {
  @ApiProperty()
  code!: string;

  @ApiProperty()
  gameSlug!: string;

  @ApiProperty(lineKeyProperty)
  messageKey!: ChallengeLineKey;

  @ApiProperty({ description: 'The preset line the sender picked' })
  message!: string;
}

@ApiSchema({ name: 'CreatedChallengeResponse' })
export class CreatedChallengeResponse {
  @ApiProperty()
  data!: CreatedChallengeDto;
}

@ApiSchema({ name: 'ChallengeResponse' })
export class ChallengeResponse {
  @ApiProperty()
  data!: ChallengeDto;
}
