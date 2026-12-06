import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, registerUser, loginUser } from './helpers/auth';
import type { TestUser } from './helpers/auth';

const prisma = getPrisma();

async function createJoinRequestFixture(
  actor?: TestUser,
  actorRole: 'OWNER' | 'ADMIN' | 'MEMBER' = 'OWNER'
) {
  const actorRecord = actor
    ? await prisma.user.findUniqueOrThrow({
        where: { email: actor.email },
        select: { id: true }
      })
    : null;

  const owner =
    actorRecord && actorRole === 'OWNER'
      ? actorRecord
      : await prisma.user.create({
          data: {
            email: `owner-${randomUUID()}@example.com`,
            name: 'E2E Community Owner'
          },
          select: { id: true }
        });

  const community = await prisma.community.create({
    data: {
      name: `E2E Join Requests ${randomUUID()}`,
      visibility: 'PUBLIC',
      joinPolicy: 'APPROVAL',
      memberships: {
        create: [
          {
            userId: owner.id,
            role: 'OWNER',
            status: 'ACTIVE'
          },
          ...(actorRecord && actorRole !== 'OWNER'
            ? [
                {
                  userId: actorRecord.id,
                  role: actorRole,
                  status: 'ACTIVE'
                } as const
              ]
            : [])
        ]
      }
    },
    select: { id: true, name: true }
  });

  const requesterName = 'E2E Join Requester';

  const requester = await prisma.user.create({
    data: {
      email: `requester-${randomUUID()}@example.com`,
      name: requesterName
    },
    select: { id: true }
  });

  await prisma.communityMembership.create({
    data: {
      communityId: community.id,
      userId: requester.id,
      role: 'MEMBER',
      status: 'PENDING'
    }
  });

  return { community, requester, requesterName };
}

test.describe('Community Join Requests Admin E2E', () => {
  test('allows an owner to approve a pending request', async ({ page }) => {
    const actor = createTestUser();

    await registerUser(page, actor);
    await loginUser(page, actor);

    const fixture = await createJoinRequestFixture(actor, 'OWNER');

    await page.goto(`/communities/${fixture.community.id}`);

    const panel = page.getByRole('region', {
      name: 'Solicitações para entrar'
    });

    await expect(panel).toBeVisible();
    await expect(panel.getByText(fixture.requesterName)).toBeVisible();

    const requestCard = panel.locator('.request-card').filter({
      hasText: fixture.requesterName
    });

    await requestCard.getByRole('button', { name: 'Aprovar' }).click();

    await expect(panel.getByText(fixture.requesterName)).toHaveCount(0);
    await expect(panel.getByText('Não há solicitações pendentes.')).toBeVisible();

    const membership = await prisma.communityMembership.findUniqueOrThrow({
      where: {
        userId_communityId: {
          userId: fixture.requester.id,
          communityId: fixture.community.id
        }
      }
    });

    expect(membership.status).toBe('ACTIVE');
    expect(membership.role).toBe('MEMBER');
    expect(membership.joinedAt).not.toBeNull();
  });

  test('allows an admin to reject a pending request', async ({ page }) => {
    const actor = createTestUser();

    await registerUser(page, actor);
    await loginUser(page, actor);

    const fixture = await createJoinRequestFixture(actor, 'ADMIN');

    await page.goto(`/communities/${fixture.community.id}`);

    const panel = page.getByRole('region', {
      name: 'Solicitações para entrar'
    });

    await expect(panel).toBeVisible();
    await expect(panel.getByText(fixture.requesterName)).toBeVisible();

    const requestCard = panel.locator('.request-card').filter({
      hasText: fixture.requesterName
    });

    await requestCard.getByRole('button', { name: 'Recusar' }).click();

    await expect(panel.getByText(fixture.requesterName)).toHaveCount(0);
    await expect(panel.getByText('Não há solicitações pendentes.')).toBeVisible();

    const membership = await prisma.communityMembership.findUniqueOrThrow({
      where: {
        userId_communityId: {
          userId: fixture.requester.id,
          communityId: fixture.community.id
        }
      }
    });

    expect(membership.status).toBe('REJECTED');
  });

  test('does not show the management panel to regular members', async ({ page }) => {
    const actor = createTestUser();

    await registerUser(page, actor);
    await loginUser(page, actor);

    const fixture = await createJoinRequestFixture(actor, 'MEMBER');

    await page.goto(`/communities/${fixture.community.id}`);

    await expect(page.getByRole('heading', { name: fixture.community.name })).toBeVisible();

    await expect(page.getByRole('region', { name: 'Solicitações para entrar' })).toHaveCount(0);
  });

  test('does not show the management panel to visitors', async ({ page }) => {
    const fixture = await createJoinRequestFixture();

    await page.goto(`/communities/${fixture.community.id}`);

    await expect(page.getByRole('heading', { name: fixture.community.name })).toBeVisible();

    await expect(page.getByRole('region', { name: 'Solicitações para entrar' })).toHaveCount(0);
  });
});
