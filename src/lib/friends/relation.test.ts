import { describe, expect, it } from 'vitest';
import {
  canApply,
  FRIENDSHIP_ACTIONS,
  isFriendshipAction,
  orderPair,
  relationFor,
  type FriendshipAction,
  type Relation
} from './relation';

describe('orderPair', () => {
  it('puts the smaller id first, whatever the order given', () => {
    expect(orderPair('b', 'a')).toEqual(['a', 'b']);
    expect(orderPair('a', 'b')).toEqual(['a', 'b']);
  });
});

describe('relationFor', () => {
  it('is none without a friendship', () => {
    expect(relationFor('me', null)).toBe('none');
  });

  it('tells who asked while pending', () => {
    expect(relationFor('me', { requesterId: 'me', status: 'PENDING' })).toBe('sent');
    expect(relationFor('me', { requesterId: 'other', status: 'PENDING' })).toBe('received');
  });

  it('is friends once accepted, for both sides', () => {
    expect(relationFor('me', { requesterId: 'me', status: 'ACCEPTED' })).toBe('friends');
    expect(relationFor('me', { requesterId: 'other', status: 'ACCEPTED' })).toBe('friends');
  });
});

describe('canApply', () => {
  const allowed: [FriendshipAction, Relation][] = [
    ['request', 'none'],
    ['accept', 'received'],
    ['reject', 'received'],
    ['cancel', 'sent'],
    ['remove', 'friends']
  ];
  const relations: Relation[] = ['none', 'sent', 'received', 'friends'];

  // Every action against every situation: only the five pairs above are allowed.
  for (const action of FRIENDSHIP_ACTIONS) {
    for (const relation of relations) {
      const expected = allowed.some(([a, r]) => a === action && r === relation);

      it(`${action} when ${relation}: ${expected ? 'allowed' : 'refused'}`, () => {
        expect(canApply(action, relation)).toBe(expected);
      });
    }
  }
});

describe('isFriendshipAction', () => {
  it('accepts only the known actions', () => {
    expect(isFriendshipAction('accept')).toBe(true);
    expect(isFriendshipAction('block')).toBe(false);
    expect(isFriendshipAction(undefined)).toBe(false);
  });
});
