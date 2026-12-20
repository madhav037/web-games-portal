import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export const presenceStates = ['in-room', 'playing', 'online', 'none'] as const;
export type PresenceState = (typeof presenceStates)[number];

@ApiSchema({ name: 'CreatedFriendLink' })
export class CreatedFriendLinkDto {
  @ApiProperty({ description: '8 lowercase characters without lookalikes' })
  code!: string;

  @ApiProperty({ format: 'uri', description: 'The Friend link to send' })
  url!: string;

  @ApiProperty({ format: 'date-time' })
  expiresAt!: Date;
}

@ApiSchema({ name: 'FriendLink' })
export class FriendLinkDto {
  @ApiProperty({ description: "The sender's chat name" })
  fromChatName!: string;

  @ApiProperty({ description: 'The signed-in Account made this link' })
  own!: boolean;

  @ApiProperty({ description: 'The signed-in Account and the sender are already Friends' })
  alreadyFriends!: boolean;

  @ApiProperty({ format: 'date-time' })
  expiresAt!: Date;
}

@ApiSchema({ name: 'Presence' })
export class PresenceDto {
  @ApiProperty({ enum: presenceStates, enumName: 'PresenceState' })
  state!: PresenceState;

  @ApiPropertyOptional({ description: 'The Game, for in-room and playing' })
  gameSlug?: string;

  @ApiPropertyOptional()
  gameTitle?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'When this state ends unless it is renewed; absent for none',
  })
  until?: string;
}

@ApiSchema({ name: 'Friend' })
export class FriendDto {
  @ApiProperty({ format: 'uuid' })
  friendId!: string;

  @ApiProperty()
  chatName!: string;

  @ApiProperty()
  presence!: PresenceDto;
}

@ApiSchema({ name: 'AcceptedFriendLink' })
export class AcceptedFriendLinkDto {
  @ApiProperty()
  friend!: FriendDto;
}

@ApiSchema({ name: 'FriendList' })
export class FriendListDto {
  @ApiProperty({ description: 'The signed-in Account shares its Presence' })
  showPresence!: boolean;

  @ApiProperty({
    type: [FriendDto],
    description:
      'Friends with a chat name, in a room, playing, online, then the rest, each by chat name',
  })
  friends!: FriendDto[];
}

@ApiSchema({ name: 'CreatedFriendLinkResponse' })
export class CreatedFriendLinkResponse {
  @ApiProperty()
  data!: CreatedFriendLinkDto;
}

@ApiSchema({ name: 'FriendLinkResponse' })
export class FriendLinkResponse {
  @ApiProperty()
  data!: FriendLinkDto;
}

@ApiSchema({ name: 'AcceptedFriendLinkResponse' })
export class AcceptedFriendLinkResponse {
  @ApiProperty()
  data!: AcceptedFriendLinkDto;
}

@ApiSchema({ name: 'FriendListResponse' })
export class FriendListResponse {
  @ApiProperty()
  data!: FriendListDto;
}

@ApiSchema({ name: 'OpenFriendLinksResponse' })
export class OpenFriendLinksResponse {
  @ApiProperty({ type: [CreatedFriendLinkDto], description: 'Open Friend links, newest first' })
  data!: CreatedFriendLinkDto[];
}

export class FriendParams {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all')
  friendId!: string;
}

@ApiSchema({ name: 'DeclineFriendLink' })
export class DeclineFriendLinkBody {
  @ApiPropertyOptional({ description: 'Also block the sender' })
  @IsOptional()
  @IsBoolean()
  block?: boolean;
}

@ApiSchema({ name: 'SetPresence' })
export class SetPresenceBody {
  @ApiPropertyOptional({
    description: 'The open room the signed-in Account is a Member of; without it, online',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  roomCode?: string;
}

@ApiSchema({ name: 'ShowPresence' })
export class ShowPresenceBody {
  @ApiProperty({ description: 'Show my activity to Friends' })
  @IsBoolean()
  show!: boolean;
}
