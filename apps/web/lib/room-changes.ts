import type { RoomMember } from '@wgp/api-contract/rooms';

type Who = Pick<RoomMember, 'memberId' | 'chatName' | 'owner' | 'you'>;

const names = (members: Who[]) => members.map(({ chatName }) => chatName).join(', ');

const missingFrom = (members: Who[], others: Who[]) =>
  members.filter(({ memberId }) => !others.some((other) => other.memberId === memberId));

export function membersNote(before: Who[], after: Who[]): string | undefined {
  const joined = missingFrom(after, before);
  const left = missingFrom(before, after);
  const owner = after.find((member) => member.owner);
  const ownerBefore = before.find((member) => member.owner);
  const said = [
    joined.length > 0 ? `${names(joined)} joined.` : '',
    left.length > 0 ? `${names(left)} left.` : '',
    owner && ownerBefore && owner.memberId !== ownerBefore.memberId
      ? owner.you
        ? 'You are the owner now.'
        : `${owner.chatName} is the owner now.`
      : '',
  ].filter(Boolean);
  return said.length > 0 ? said.join(' ') : undefined;
}
