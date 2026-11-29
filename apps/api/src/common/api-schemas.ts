import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { type ErrorCode, type ErrorDetail, errorStatus } from './errors.js';

@ApiSchema({ name: 'ErrorDetail' })
class ErrorDetailSchema implements ErrorDetail {
  @ApiProperty()
  field!: string;

  @ApiProperty()
  message!: string;
}

@ApiSchema({ name: 'ErrorBody' })
class ErrorBody {
  @ApiProperty({ enum: Object.keys(errorStatus), enumName: 'ErrorCode' })
  code!: ErrorCode;

  @ApiProperty()
  message!: string;

  @ApiProperty()
  requestId!: string;

  @ApiPropertyOptional({ type: [ErrorDetailSchema] })
  details?: ErrorDetailSchema[];
}

@ApiSchema({ name: 'ErrorResponse' })
export class ErrorResponse {
  @ApiProperty()
  error!: ErrorBody;
}

@ApiSchema({ name: 'PageMeta' })
export class PageMeta {
  @ApiProperty({ type: String, nullable: true, description: 'Pass as `cursor` for the next page' })
  nextCursor!: string | null;
}
