import { describe, expect, it } from 'vitest';
import { createCommunitySchema, createCommunityInvitationSchema } from './community';

const USER_ID = 'cmuser00000000000000001';

describe('createCommunitySchema', () => {
  it('accepts valid community data', () => {
    const result = createCommunitySchema.safeParse({
      name: '  My Community  ',
      description: 'A community description.',
      visibility: 'PUBLIC',
      joinPolicy: 'OPEN'
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.name).toBe('My Community');
    }
  });

  it('accepts an empty description', () => {
    const result = createCommunitySchema.safeParse({
      name: 'My Community',
      description: '',
      visibility: 'PUBLIC',
      joinPolicy: 'OPEN'
    });

    expect(result.success).toBe(true);
  });

  it('rejects an empty name', () => {
    const result = createCommunitySchema.safeParse({
      name: '   ',
      visibility: 'PUBLIC',
      joinPolicy: 'OPEN'
    });

    expect(result.success).toBe(false);
  });

  it('rejects a name longer than 100 characters', () => {
    const result = createCommunitySchema.safeParse({
      name: 'a'.repeat(101),
      visibility: 'PUBLIC',
      joinPolicy: 'OPEN'
    });

    expect(result.success).toBe(false);
  });

  it('rejects a description longer than 2000 characters', () => {
    const result = createCommunitySchema.safeParse({
      name: 'My Community',
      description: 'a'.repeat(2001),
      visibility: 'PUBLIC',
      joinPolicy: 'OPEN'
    });

    expect(result.success).toBe(false);
  });

  it('rejects invalid visibility values', () => {
    const result = createCommunitySchema.safeParse({
      name: 'My Community',
      visibility: 'UNLISTED',
      joinPolicy: 'OPEN'
    });

    expect(result.success).toBe(false);
  });

  it('rejects invalid join policy values', () => {
    const result = createCommunitySchema.safeParse({
      name: 'My Community',
      visibility: 'PUBLIC',
      joinPolicy: 'ANYONE'
    });

    expect(result.success).toBe(false);
  });

  it('rejects missing required fields', () => {
    const result = createCommunitySchema.safeParse({
      name: 'My Community'
    });

    expect(result.success).toBe(false);
  });
});

describe('createCommunityInvitationSchema', () => {
  it('accepts a valid invited user ID', () => {
    const result = createCommunityInvitationSchema.safeParse({
      invitedUserId: USER_ID
    });

    expect(result.success).toBe(true);
  });

  it('trims whitespace from the invited user ID', () => {
    const result = createCommunityInvitationSchema.safeParse({
      invitedUserId: `  ${USER_ID}  `
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.invitedUserId).toBe(USER_ID);
    }
  });

  it('rejects an empty invited user ID', () => {
    const result = createCommunityInvitationSchema.safeParse({
      invitedUserId: '   '
    });

    expect(result.success).toBe(false);
  });

  it('rejects a missing invited user ID', () => {
    const result = createCommunityInvitationSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it('rejects a value that is not an id, with a message in Portuguese', () => {
    for (const invitedUserId of ['user-123', 'USER00000000000000000001', 'a'.repeat(19)]) {
      const result = createCommunityInvitationSchema.safeParse({ invitedUserId });

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(result.error.issues[0].message).toBe('Informe um usuário válido.');
      }
    }
  });

  it('asks for the user when the field is empty', () => {
    const result = createCommunityInvitationSchema.safeParse({ invitedUserId: '' });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Informe o usuário que será convidado.');
    }
  });

  it('accepts ids of 20 and 40 characters and refuses 19 and 41', () => {
    for (const [size, ok] of [
      [20, true],
      [40, true],
      [19, false],
      [41, false]
    ] as const) {
      const result = createCommunityInvitationSchema.safeParse({ invitedUserId: 'a'.repeat(size) });

      expect(result.success).toBe(ok);
    }
  });
});
