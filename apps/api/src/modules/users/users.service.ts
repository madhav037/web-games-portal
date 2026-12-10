import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';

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

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
