import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageMeta } from '../../common/api-schemas.js';
import { type ChatReportReasonKey, chatReportReasonKeys } from '../reports/chat-report-reasons.js';
import { cleanText } from './message-safety.js';
import { ChatAccessDto } from '../users/chat-access.dto.js';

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
  @Transform(({ value }: { value: unknown }) => cleanText(value))
  @IsString()
  @Matches(chatNamePattern, {
    message: 'chatName must be 2 to 20 letters, digits, spaces, - or _',
  })
  chatName!: string;
}

export class RoomMemberParams {
  @ApiProperty()
  @IsString()
  code!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('all')
  memberId!: string;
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

  @ApiProperty({ enum: ['open', 'closed'], enumName: 'RoomState' })
  status!: 'open' | 'closed';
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

  @ApiProperty({ description: 'The signed-in Account blocked this member' })
  blocked!: boolean;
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

  @ApiProperty({ description: 'Voice is switched on (ROOM_VOICE)' })
  voiceEnabled!: boolean;

  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'Members seated in Voice now; empty unless the Account is a member',
  })
  voice!: string[];

  @ApiProperty({
    description: "The signed-in Account's chat access; paused or removed Accounts cannot use rooms",
  })
  chatAccess!: ChatAccessDto;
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

@ApiSchema({ name: 'SendChatMessage' })
export class SendChatMessageBody {
  @ApiProperty({
    minLength: 1,
    maxLength: 500,
    description: 'Plain text; control characters are removed, then it is trimmed',
  })
  @Transform(({ value }: { value: unknown }) => cleanText(value))
  @IsString()
  @Length(1, 500)
  body!: string;
}

export class ListChatMessagesQuery {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only messages older than this one: `meta.nextCursor` of the previous page',
  })
  @IsOptional()
  @IsUUID('all')
  before?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only messages newer than this one, to catch up after a reconnect',
  })
  @IsOptional()
  @IsUUID('all')
  after?: string;

  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 100, default: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;
}

@ApiSchema({ name: 'ChatMessage' })
export class ChatMessageDto {
  @ApiProperty({ format: 'uuid', description: 'Sorts by time; use as a cursor' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  memberId!: string;

  @ApiProperty()
  chatName!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  sentAt!: Date;
}

@ApiSchema({ name: 'ChatMessageResponse' })
export class ChatMessageResponse {
  @ApiProperty()
  data!: ChatMessageDto;
}

@ApiSchema({ name: 'ChatMessagePage' })
export class ChatMessagePage {
  @ApiProperty({ type: [ChatMessageDto], description: 'Newest first' })
  data!: ChatMessageDto[];

  @ApiProperty()
  meta!: PageMeta;
}

@ApiSchema({ name: 'RealtimeTicket' })
export class RealtimeTicketDto {
  @ApiProperty({ description: 'Works once, for 60 seconds' })
  ticket!: string;

  @ApiProperty({ format: 'uri', description: 'Where to open the realtime socket' })
  url!: string;
}

@ApiSchema({ name: 'RealtimeTicketResponse' })
export class RealtimeTicketResponse {
  @ApiProperty()
  data!: RealtimeTicketDto;
}

@ApiSchema({ name: 'InviteFriend' })
export class InviteFriendBody {
  @ApiProperty({ format: 'uuid', description: 'The Friend to invite into this room' })
  @IsUUID('all')
  friendId!: string;
}

@ApiSchema({ name: 'RoomInvite' })
export class RoomInviteDto {
  @ApiProperty({ description: 'Join through /r/<roomCode>' })
  roomCode!: string;

  @ApiProperty()
  gameSlug!: string;

  @ApiProperty()
  gameTitle!: string;

  @ApiProperty({ description: "The inviting Friend's chat name" })
  fromChatName!: string;

  @ApiProperty({ format: 'date-time' })
  expiresAt!: Date;
}

@ApiSchema({ name: 'RoomInviteList' })
export class RoomInviteList {
  @ApiProperty({ type: [RoomInviteDto], description: 'Open Room invites, newest first' })
  data!: RoomInviteDto[];
}

@ApiSchema({ name: 'IceServer' })
export class IceServerDto {
  @ApiProperty({ type: [String] })
  urls!: string[];

  @ApiPropertyOptional()
  username?: string;

  @ApiPropertyOptional()
  credential?: string;
}

export class VoiceCallQuery {
  @ApiProperty({
    format: 'uuid',
    description:
      'Made by the browser for each tap on Join voice; tells two tabs of one Account apart',
  })
  @IsUUID('all')
  callId!: string;
}

@ApiSchema({ name: 'VoiceSeat' })
export class VoiceSeatDto {
  @ApiProperty({ type: [IceServerDto] })
  iceServers!: IceServerDto[];

  @ApiProperty({ enum: ['all', 'relay'], enumName: 'IceTransportPolicy' })
  iceTransportPolicy!: 'all' | 'relay';

  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'Seated Members this one may connect to; the newcomer offers to each',
  })
  peers!: string[];

  @ApiProperty({ description: 'How long the seat lasts without a renewal' })
  seatSeconds!: number;
}

@ApiSchema({ name: 'VoiceSeatResponse' })
export class VoiceSeatResponse {
  @ApiProperty()
  data!: VoiceSeatDto;
}

@ApiSchema({ name: 'CreateChatReport' })
export class CreateChatReportBody {
  @ApiProperty({ format: 'uuid', description: 'The member being reported' })
  @IsUUID('all')
  memberId!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      "The reported message, one of that member's in this room; leave out to report the member",
  })
  @IsOptional()
  @IsUUID('all')
  messageId?: string;

  @ApiProperty({ enum: chatReportReasonKeys, enumName: 'ChatReportReasonKey' })
  @IsIn(chatReportReasonKeys)
  reason!: ChatReportReasonKey;
}

export class BlockParams {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all')
  memberId!: string;
}

@ApiSchema({ name: 'BlockedPlayer' })
export class BlockedPlayerDto {
  @ApiProperty({ format: 'uuid' })
  memberId!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Null after an admin reset it' })
  chatName!: string | null;
}

@ApiSchema({ name: 'BlockedPlayerList' })
export class BlockedPlayerList {
  @ApiProperty({ type: [BlockedPlayerDto], description: 'Newest block first' })
  data!: BlockedPlayerDto[];
}
