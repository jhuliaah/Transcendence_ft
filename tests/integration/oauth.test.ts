// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import { signInWithGoogle } from '../../src/lib/server/services/oauth';

const prisma = getPrisma();
const emails = ['google-new@example.com', 'google-existing@example.com'];
const subs = ['google-sub-new', 'google-sub-existing', 'google-sub-unverified'];

async function cleanUp() {
  await prisma.oAuthAccount.deleteMany({ where: { providerUserId: { in: subs } } });
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
}

beforeEach(cleanUp);

afterAll(async () => {
  await cleanUp();
  await prisma.$disconnect();
});

describe('signInWithGoogle', () => {
  it('creates a user without password or name on the first sign-in', async () => {
    const result = await signInWithGoogle({
      sub: 'google-sub-new',
      email: 'Google-New@Example.com',
      emailVerified: true,
      name: 'Google User'
    });

    expect(result).toMatchObject({
      success: true,
      isNewUser: true,
      user: { email: 'google-new@example.com', name: null }
    });

    const stored = await prisma.user.findUnique({
      where: { email: 'google-new@example.com' },
      include: { oauthAccounts: true }
    });

    expect(stored?.passwordHash).toBeNull();
    expect(stored?.oauthAccounts).toEqual([
      expect.objectContaining({ provider: 'google', providerUserId: 'google-sub-new' })
    ]);
  });

  it('signs the same Google account into the same user again', async () => {
    const profile = {
      sub: 'google-sub-new',
      email: 'google-new@example.com',
      emailVerified: true,
      name: null
    };

    const first = await signInWithGoogle(profile);
    const second = await signInWithGoogle(profile);

    expect(first.success && second.success).toBe(true);

    if (first.success && second.success) {
      expect(second.user.id).toBe(first.user.id);
      expect(second.isNewUser).toBe(false);
    }

    expect(await prisma.user.count({ where: { email: 'google-new@example.com' } })).toBe(1);
  });

  it('links Google to an existing account with the same email', async () => {
    const existing = await prisma.user.create({
      data: { email: 'google-existing@example.com', name: 'Existing User' }
    });

    const result = await signInWithGoogle({
      sub: 'google-sub-existing',
      email: 'google-existing@example.com',
      emailVerified: true,
      name: 'Other Name'
    });

    expect(result).toEqual({
      success: true,
      isNewUser: false,
      user: { id: existing.id, email: 'google-existing@example.com', name: 'Existing User' }
    });

    const accounts = await prisma.oAuthAccount.findMany({ where: { userId: existing.id } });
    expect(accounts).toHaveLength(1);
  });

  it('does not create or link anything for an unverified email', async () => {
    await prisma.user.create({ data: { email: 'google-existing@example.com' } });

    const result = await signInWithGoogle({
      sub: 'google-sub-unverified',
      email: 'google-existing@example.com',
      emailVerified: false,
      name: null
    });

    expect(result).toEqual({ success: false, reason: 'EMAIL_NOT_VERIFIED' });
    expect(
      await prisma.oAuthAccount.count({ where: { providerUserId: 'google-sub-unverified' } })
    ).toBe(0);
  });

  it('handles two simultaneous first sign-ins without duplicating the user', async () => {
    const profile = {
      sub: 'google-sub-new',
      email: 'google-new@example.com',
      emailVerified: true,
      name: null
    };

    const [a, b] = await Promise.all([signInWithGoogle(profile), signInWithGoogle(profile)]);

    expect(a.success && b.success).toBe(true);

    if (a.success && b.success) {
      expect(a.user.id).toBe(b.user.id);
    }

    expect(await prisma.user.count({ where: { email: 'google-new@example.com' } })).toBe(1);
  });
});
