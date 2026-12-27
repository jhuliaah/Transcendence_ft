import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';

import { MAX_AVATAR_BYTES } from '../../src/lib/avatar/rules';
import { getPrisma } from '../../src/lib/server/db';
import { getAvatar, removeAvatar, saveAvatar } from '../../src/lib/server/services/avatar';
import { listFriendIds } from '../../src/lib/server/services/friendship';
import { cleanupTestData } from './helpers/cleanup';

const prisma = getPrisma();
const emails: string[] = [];

async function createPng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 1,
      height: 1,
      channels: 4,
      background: { r: 255, g: 0, b: 0, alpha: 1 }
    }
  })
    .png()
    .toBuffer();
}

async function createUser() {
  const email = `avatar-${randomUUID()}@example.com`;
  emails.push(email);
  return prisma.user.create({ data: { email, name: 'Ana' }, select: { id: true } });
}

const urlOf = async (id: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id }, select: { avatarUrl: true } })).avatarUrl;

afterAll(async () => {
  await cleanupTestData({ userEmails: emails });
});

describe('avatar', () => {
  it('saves the photo, points the profile at it and can remove it', async () => {
    const { id } = await createUser();
    const png = await createPng();

    await expect(saveAvatar(id, new File([png], 'me.png'))).resolves.toEqual({ ok: true });
    expect(await urlOf(id)).toMatch(new RegExp(`^/avatars/${id}\\?v=\\d+$`));
    expect((await getAvatar(id))?.mimeType).toBe('image/png');
    expect(new Uint8Array((await getAvatar(id))!.data)).toEqual(new Uint8Array(png));

    await removeAvatar(id);
    expect(await urlOf(id)).toBeNull();
    expect(await getAvatar(id)).toBeNull();
  });

  it.each([
    ['missing', new File([], 'empty.png')],
    ['too_large', new File([new Uint8Array(MAX_AVATAR_BYTES + 1)], 'big.png')],
    ['not_image', new File(['<svg/>'], 'fake.png', { type: 'image/png' })],
    [
      'not_image',
      new File(
        [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])],
        'corrupt.png',
        { type: 'image/png' }
      )
    ]
  ])('refuses invalid upload (%s) without writing', async (error, file) => {
    const { id } = await createUser();

    await expect(saveAvatar(id, file)).resolves.toEqual({ ok: false, error });
    expect(await urlOf(id)).toBeNull();
    expect(await getAvatar(id)).toBeNull();
  });

  it('lists only accepted friends, from either side', async () => {
    const [a, b, c] = [await createUser(), await createUser(), await createUser()];
    const pair = (x: string, y: string) => (x < y ? [x, y] : [y, x]);

    for (const [other, status] of [
      [b.id, 'ACCEPTED'],
      [c.id, 'PENDING']
    ] as const) {
      const [userAId, userBId] = pair(a.id, other);

      await prisma.friendship.create({
        data: { userAId, userBId, requesterId: a.id, status }
      });
    }

    expect(await listFriendIds(a.id)).toEqual([b.id]);
    expect(await listFriendIds(b.id)).toEqual([a.id]);
    expect(await listFriendIds(c.id)).toEqual([]);

    await prisma.friendship.deleteMany({ where: { requesterId: a.id } });
    await prisma.event.deleteMany({ where: { authorId: a.id } });
  });
});
