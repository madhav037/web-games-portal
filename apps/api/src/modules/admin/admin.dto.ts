import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export const secondFactorStates = ['setup-required', 'required', 'verified'] as const;
export type SecondFactorState = (typeof secondFactorStates)[number];

@ApiSchema({ name: 'AdminMe' })
export class AdminMeDto {
  @ApiProperty({
    enum: secondFactorStates,
    enumName: 'SecondFactorState',
    description: 'Which two-factor screen the admin needs, or verified for the panel',
  })
  secondFactor!: SecondFactorState;
}

@ApiSchema({ name: 'AdminMeResponse' })
export class AdminMeResponse {
  @ApiProperty()
  data!: AdminMeDto;
}

@ApiSchema({ name: 'SecondFactorSetup' })
export class SecondFactorSetupDto {
  @ApiProperty({ description: 'The base32 key to type into an authenticator app' })
  key!: string;

  @ApiProperty({ description: 'An otpauth:// link that opens the authenticator app' })
  uri!: string;
}

@ApiSchema({ name: 'SecondFactorSetupResponse' })
export class SecondFactorSetupResponse {
  @ApiProperty()
  data!: SecondFactorSetupDto;
}

@ApiSchema({ name: 'SecondFactorCode' })
export class SecondFactorCodeBody {
  @ApiProperty({ pattern: '^\\d{6}$', description: 'The six digits the authenticator app shows' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\s/g, '') : value,
  )
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be six digits' })
  code!: string;
}
