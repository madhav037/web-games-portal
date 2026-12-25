import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

const ageConfirmedDescription =
  "The device's answer to the age screen: true when 13 or older. Needed only to create an Account";

@ApiSchema({ name: 'RequestEmailLink' })
export class RequestEmailLinkBody {
  @ApiProperty({ format: 'email' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ description: ageConfirmedDescription })
  @IsOptional()
  @IsBoolean()
  ageConfirmed?: boolean;
}

@ApiSchema({ name: 'ConfirmEmailLink' })
export class ConfirmEmailLinkBody {
  @ApiProperty({ description: 'The token from the sign-in link' })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  token!: string;

  @ApiPropertyOptional({ description: ageConfirmedDescription })
  @IsOptional()
  @IsBoolean()
  ageConfirmed?: boolean;
}

@ApiSchema({ name: 'Me' })
export class MeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, nullable: true, format: 'email' })
  email!: string | null;
}

export class DeleteMeQuery {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'The Account the page showed; any other signed-in Account is kept',
  })
  @IsOptional()
  @IsUUID()
  accountId?: string;
}

@ApiSchema({ name: 'MeResponse' })
export class MeResponse {
  @ApiProperty()
  data!: MeDto;
}
