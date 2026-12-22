import { describe, expect, it } from 'vitest';
import { membersNote } from './room-changes';

const member = (chatName: string, { owner = false, you = false } = {}) => ({
  memberId: chatName,
  chatName,
  owner,
  you,
});

describe('what changed among the members of a room', () => {
  it('names who joined and who left', () => {
    const mia = member('Mia', { owner: true, you: true });
    expect(membersNote([mia], [mia, member('Leo')])).toBe('Leo joined.');
    expect(membersNote([mia, member('Leo'), member('Zoe')], [mia])).toBe('Leo, Zoe left.');
  });

  it('says who the owner is after the owner left', () => {
    const before = [member('Mia', { owner: true }), member('Leo', { you: true }), member('Zoe')];
    expect(membersNote(before, [member('Leo', { owner: true, you: true }), member('Zoe')])).toBe(
      'Mia left. You are the owner now.',
    );
    expect(
      membersNote(before, [member('Leo', { you: true }), member('Zoe', { owner: true })]),
    ).toBe('Mia left. Zoe is the owner now.');
  });

  it('says nothing when only a name or a block changed', () => {
    const mia = member('Mia', { owner: true });
    expect(membersNote([mia], [{ ...mia, chatName: 'Mimi' }])).toBeUndefined();
  });
});
