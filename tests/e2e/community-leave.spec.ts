import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, registerUser, loginUser } from './helpers/auth';

const prisma = getPrisma();

async function createCommunityWithMembership(userId: string, role: 'OWNER' | 'MEMBER') {
  const owner =
    role === 'OWNER'
      ? { id: userId }
      : await prisma.user.create({
          data: {
            email: `owner-${randomUUID()}@example.com`,
            name: 'E2E Community Owner'
          },
          select: { id: true }
        });

  return prisma.community.create({
    data: {
      name: `E2E Leave Community ${randomUUID()}`,
      visibility: 'PUBLIC',
      joinPolicy: 'APPROVAL',
      memberships: {
        create: [
          {
            userId: owner.id,
            role: 'OWNER',
            status: 'ACTIVE'
          },
          ...(role === 'MEMBER'
            ? [
                {
                  userId,
                  role: 'MEMBER' as const,
                  status: 'ACTIVE' as const
                }
              ]
            : [])
        ]
      }
    },
    select: { id: true }
  });
}

test.describe('Community Leave E2E', () => {
  const requestOptions = {
    headers: {
      Origin: 'http://127.0.0.1:4173'
    }
  };

  test('allows an active member to leave a community', async ({ page }) => {
    const user = createTestUser();

    await registerUser(page, user);
    await loginUser(page, user);

    const userRecord = await prisma.user.findUniqueOrThrow({
      where: { email: user.email },
      select: { id: true }
    });

    const community = await createCommunityWithMembership(userRecord.id, 'MEMBER');

    const response = await page.request.post(`/communities/${community.id}/leave`, requestOptions);

    expect(response.status()).toBe(204);

    const membership = await prisma.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId: userRecord.id,
          communityId: community.id
        }
      }
    });

    expect(membership).not.toBeNull();
    expect(membership?.status).toBe('LEFT');
    expect(membership?.role).toBe('MEMBER');
  });

  test('prevents the last owner from leaving a community', async ({ page }) => {
    const user = createTestUser();

    await registerUser(page, user);
    await loginUser(page, user);

    const userRecord = await prisma.user.findUniqueOrThrow({
      where: { email: user.email },
      select: { id: true }
    });

    const community = await createCommunityWithMembership(userRecord.id, 'OWNER');

    const response = await page.request.post(`/communities/${community.id}/leave`, requestOptions);

    expect(response.status()).toBe(409);

    const body = await response.json();
    expect(body.error).toBe('LAST_OWNER');

    const membership = await prisma.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId: userRecord.id,
          communityId: community.id
        }
      }
    });

    expect(membership?.status).toBe('ACTIVE');
    expect(membership?.role).toBe('OWNER');
  });

  test('rejects unauthenticated leave requests', async ({ page }) => {
    const owner = await prisma.user.create({
      data: {
        email: `owner-${randomUUID()}@example.com`,
        name: 'E2E Community Owner'
      },
      select: { id: true }
    });

    const community = await prisma.community.create({
      data: {
        name: `E2E Leave Community ${randomUUID()}`,
        visibility: 'PUBLIC',
        joinPolicy: 'APPROVAL',
        memberships: {
          create: {
            userId: owner.id,
            role: 'OWNER',
            status: 'ACTIVE'
          }
        }
      },
      select: { id: true }
    });

    const response = await page.request.post(`/communities/${community.id}/leave`, requestOptions);

    expect(response.status()).toBe(401);

    const body = await response.json();
    expect(body.error).toBe('UNAUTHENTICATED');
  });
});
