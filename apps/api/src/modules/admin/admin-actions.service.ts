import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@wgp/db';

type AdminActionKind = Prisma.AdminActionCreateManyInput['action'];

export interface AdminActionRecord {
  userId: string;
  action: AdminActionKind;
  game?: { id: string; slug: string };
  targetUserId?: string;
}

@Injectable()
export class AdminActionsService {
  private readonly logger = new Logger('AdminAction');

  async record(
    db: Prisma.TransactionClient,
    { userId, action, game, targetUserId }: AdminActionRecord,
  ): Promise<void> {
    await db.adminAction.create({
      data: { userId, action, gameId: game?.id ?? null, targetUserId: targetUserId ?? null },
    });
    this.logger.log({
      event: 'admin-action',
      userId,
      action,
      game: game?.slug ?? null,
      ...(targetUserId ? { targetUserId } : {}),
    });
  }
}
