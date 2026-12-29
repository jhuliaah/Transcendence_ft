import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import OpenVoteCard from './OpenVoteCard.svelte';
import PendingVoteCard from './PendingVoteCard.svelte';
import type { VotePreview } from '#lib/voting/preview.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

const vote: VotePreview = {
  proposalId: 'p-1',
  communityId: 'c-1',
  communityName: 'Horta da Vila',
  title: 'Canteiro novo',
  description: 'Fazer um canteiro na praça.',
  // A little more than two days, so the label does not depend on how fast the test runs.
  closesAt: new Date(Date.now() + 2 * DAY_MS + 60_000),
  votes: 1,
  eligible: 3
};

describe('PendingVoteCard', () => {
  it('shows the voting that waits and links to its community', () => {
    render(PendingVoteCard, { vote, waiting: 1 });

    expect(screen.getByRole('heading', { name: 'Falta o seu voto' })).toBeTruthy();
    expect(screen.getByText('Canteiro novo')).toBeTruthy();
    expect(screen.getByText('Horta da Vila, fecha em 2 dias')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver e votar' }).getAttribute('href')).toBe(
      '/communities/c-1'
    );
  });

  it('says how many more votings wait', () => {
    render(PendingVoteCard, { vote, waiting: 3 });

    expect(screen.getByText('e mais 2 votações')).toBeTruthy();
  });
});

describe('OpenVoteCard', () => {
  it('shows the open voting of a public community, without a way to vote', () => {
    render(OpenVoteCard, { vote });

    expect(screen.getByRole('heading', { name: 'Em votação, fecha em 2 dias' })).toBeTruthy();
    expect(screen.getByText('Canteiro novo')).toBeTruthy();
    expect(screen.getByText('Fazer um canteiro na praça.')).toBeTruthy();
    expect(screen.getByText(/1 de 3 membros já votou/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
