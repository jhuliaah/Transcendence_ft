// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import { createCommunity } from '../../src/lib/server/services/community';
import { updateCommunitySettings } from '../../src/lib/server/services/community-settings';

import { createTestUser } from './helpers/users';
import { cleanupTestData } from './helpers/cleanup';

const prisma = getPrisma();

const emails = ['public-name-owner@example.com'];
const names = [
  'Horta Pública Única',
  'horta pública única',
  'HORTA PÚBLICA ÚNICA',
  'Horta Privada Única',
  'Corrida Pública Única',
  'Clube X Único',
  'Clube_X Único',
  'Clube%Único',
  'Barra\\Única'
];

async function cleanup() {
  await cleanupTestData({ userEmails: emails, communityNames: names });
}

beforeEach(cleanup);

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

function input(name: string, visibility: 'PUBLIC' | 'PRIVATE' = 'PUBLIC') {
  return { name, description: '', visibility, joinPolicy: 'OPEN' as const };
}

it('refuses a second public community with the same name, ignoring case', async () => {
  const owner = await createTestUser('public-name-owner@example.com', 'Dona');

  const first = await createCommunity(input('Horta Pública Única'), owner.id);
  const second = await createCommunity(input('horta pública única'), owner.id);

  expect(first.success).toBe(true);
  expect(second).toEqual({ success: false, reason: 'NAME_TAKEN' });
});

it('lets private communities repeat a public name', async () => {
  const owner = await createTestUser('public-name-owner@example.com', 'Dona');

  await createCommunity(input('Horta Pública Única'), owner.id);
  const privateOne = await createCommunity(input('Horta Pública Única', 'PRIVATE'), owner.id);
  const privateTwo = await createCommunity(input('Horta Pública Única', 'PRIVATE'), owner.id);

  expect(privateOne.success).toBe(true);
  expect(privateTwo.success).toBe(true);
});

it('frees the name when the public community is removed', async () => {
  const owner = await createTestUser('public-name-owner@example.com', 'Dona');

  const first = await createCommunity(input('Horta Pública Única'), owner.id);
  if (!first.success) throw new Error('setup failed');
  await prisma.community.update({
    where: { id: first.community.id },
    data: { deletedAt: new Date() }
  });

  expect((await createCommunity(input('Horta Pública Única'), owner.id)).success).toBe(true);
});

it('refuses to make a private community public, or rename a public one, onto a taken name', async () => {
  const owner = await createTestUser('public-name-owner@example.com', 'Dona');

  await createCommunity(input('Horta Pública Única'), owner.id);
  const privateOne = await createCommunity(input('Horta Privada Única', 'PRIVATE'), owner.id);
  const otherPublic = await createCommunity(input('Corrida Pública Única'), owner.id);
  if (!privateOne.success || !otherPublic.success) throw new Error('setup failed');

  expect(
    await updateCommunitySettings(privateOne.community.id, owner.id, input('HORTA PÚBLICA ÚNICA'))
  ).toEqual({ success: false, reason: 'NAME_TAKEN' });
  expect(
    await updateCommunitySettings(otherPublic.community.id, owner.id, input('Horta Pública Única'))
  ).toEqual({ success: false, reason: 'NAME_TAKEN' });

  const renamed = await updateCommunitySettings(otherPublic.community.id, owner.id, {
    ...input('Corrida Pública Única'),
    description: 'Mesmo nome, outra descrição.'
  });
  expect(renamed.success).toBe(true);
});

it('creates only one of two public communities with the same name sent at the same time', async () => {
  const owner = await createTestUser('public-name-owner@example.com', 'Dona');

  const results = await Promise.all([
    createCommunity(input('Horta Pública Única'), owner.id),
    createCommunity(input('HORTA PÚBLICA ÚNICA'), owner.id)
  ]);

  expect(results.filter((result) => result.success)).toHaveLength(1);
  expect(results.filter((result) => !result.success)).toEqual([
    { success: false, reason: 'NAME_TAKEN' }
  ]);
});

it('treats wildcard characters in a name as ordinary ones', async () => {
  const owner = await createTestUser('public-name-owner@example.com', 'Dona');

  for (const name of ['Clube X Único', 'Clube_X Único', 'Clube%Único', 'Barra\\Única']) {
    expect((await createCommunity(input(name), owner.id)).success).toBe(true);
    expect(await createCommunity(input(name), owner.id)).toEqual({
      success: false,
      reason: 'NAME_TAKEN'
    });
  }
});

it('lets communities that already shared a name change the rest', async () => {
  const owner = await createTestUser('public-name-owner@example.com', 'Dona');
  const data = { name: 'Horta Pública Única', visibility: 'PUBLIC' } as const;
  const old = await prisma.community.create({ data });
  await prisma.community.create({ data });

  expect(
    await updateCommunitySettings(old.id, owner.id, { ...input(data.name), description: 'Nova.' })
  ).toMatchObject({ success: true, community: { description: 'Nova.' } });
});
