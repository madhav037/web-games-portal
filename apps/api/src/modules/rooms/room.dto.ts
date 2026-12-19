import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export const chatNamePattern = /^[A-Za-z0-9_-]([A-Za-z0-9 _-]{0,18}[A-Za-z0-9_-])$/;

@ApiSchema({ name: 'CreateRoom' })
export class CreateRoomBody {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  gameSlug!: string;
}

@ApiSchema({ name: 'SetChatName' })
export class SetChatNameBody {
  @ApiProperty({
    pattern: chatNamePattern.source,
    description: '2 to 20 letters, digits, spaces, - or _, trimmed',
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(chatNamePattern, {
    message: 'chatName must be 2 to 20 letters, digits, spaces, - or _',
  })
  chatName!: string;
}

@ApiSchema({ name: 'CreatedRoom' })
export class CreatedRoomDto {
  @ApiProperty({ description: '8 lowercase characters without lookalikes' })
  code!: string;

  @ApiProperty({ format: 'uri', description: 'The invite link to share' })
  url!: string;
}

@ApiSchema({ name: 'Room' })
export class RoomDto {
  @ApiProperty()
  code!: string;

  @ApiProperty()
  gameSlug!: string;
}

@ApiSchema({ name: 'RoomMember' })
export class RoomMemberDto {
  @ApiProperty({ format: 'uuid' })
  memberId!: string;

  @ApiProperty()
  chatName!: string;

  @ApiProperty()
  owner!: boolean;

  @ApiProperty({ description: 'This member is the signed-in Account' })
  you!: boolean;
}

@ApiSchema({ name: 'RoomStatus' })
export class RoomStatusDto {
  @ApiProperty()
  code!: string;

  @ApiProperty()
  gameSlug!: string;

  @ApiProperty({ enum: ['open', 'closed'], enumName: 'RoomState' })
  status!: 'open' | 'closed';

  @ApiProperty({ description: 'The signed-in Account is in the room' })
  member!: boolean;

  @ApiProperty({ description: 'The signed-in Account owns the room' })
  owner!: boolean;

  @ApiProperty({ description: 'The room owner removed the signed-in Account' })
  removed!: boolean;

  @ApiProperty({ type: String, nullable: true, description: "The signed-in Account's chat name" })
  chatName!: string | null;

  @ApiProperty({
    type: [RoomMemberDto],
    description: 'Members with a chat name, earliest first; empty unless the Account is a member',
  })
  members!: RoomMemberDto[];
}

@ApiSchema({ name: 'CreatedRoomResponse' })
export class CreatedRoomResponse {
  @ApiProperty()
  data!: CreatedRoomDto;
}

@ApiSchema({ name: 'RoomResponse' })
export class RoomResponse {
  @ApiProperty()
  data!: RoomDto;
}

@ApiSchema({ name: 'RoomStatusResponse' })
export class RoomStatusResponse {
  @ApiProperty()
  data!: RoomStatusDto;
}
