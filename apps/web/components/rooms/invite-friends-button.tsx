'use client';

import { inviteHash } from '../../lib/after-sign-in';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

export function InviteFriendsButton() {
  return (
    <Button variant="outline" onClick={() => (window.location.hash = inviteHash)}>
      <Icon name="friends" size={20} />
      Invite friends
    </Button>
  );
}
