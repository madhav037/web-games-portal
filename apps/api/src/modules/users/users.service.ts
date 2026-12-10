import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';

export interface GoogleAccount {
  subject: string;
  email: string | undefined;
  emailVerified: boolean;
}

export type GoogleSignIn = { userId: string } | { refused: 'email-unverified' | 'age-required' };

@Injectable()
export class UsersService implements OnModuleDestroy {
  constructor(private readonly prisma: PrismaClient) {}

  async exists(email: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { email } })) > 0;
  }

  async email(id: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { email: true } });
    return user?.email ?? null;
  }

  async signInWithEmail(email: string, adultConfirmedAt: Date): Promise<string> {
    const { id } = await this.prisma.user.upsert({
      where: { email },
      create: { email, adultConfirmedAt },
      update: {},
      select: { id: true },
    });
    await this.prisma.authIdentity.upsert({
      where: { provider_providerUserId: { provider: 'email', providerUserId: email } },
      create: { userId: id, provider: 'email', providerUserId: email },
      update: {},
    });
    return id;
  }

  async signInWithGoogle(
    { subject, email, emailVerified }: GoogleAccount,
    adultConfirmedAt: Date | null,
  ): Promise<GoogleSignIn> {
    const identity = { provider: 'google', providerUserId: subject } as const;
    const known = await this.prisma.authIdentity.findUnique({
      where: { provider_providerUserId: identity },
      select: { userId: true },
    });
    if (known) return { userId: known.userId };
    if (!email || !emailVerified) return { refused: 'email-unverified' };
    const address = email.toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email: address },
      select: { id: true },
    });
    const userId =
      existing?.id ??
      (adultConfirmedAt &&
        (await this.prisma.user.create({ data: { email: address, adultConfirmedAt } })).id);
    if (!userId) return { refused: 'age-required' };
    await this.prisma.authIdentity.upsert({
      where: { provider_providerUserId: identity },
      create: { userId, ...identity },
      update: {},
    });
    return { userId };
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
