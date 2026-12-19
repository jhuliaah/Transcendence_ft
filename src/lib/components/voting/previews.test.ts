import { render, screen } from '@testing-library/svelte';
import { expect, it } from 'vitest';
import OpenVoteCard from './OpenVoteCard.svelte';
import PendingVoteCard from './PendingVoteCard.svelte';
import VoteBar from './VoteBar.svelte';

// While voting has no backend, the blocks must not look like a real vote nor offer an action.
it.each([
  ['home', PendingVoteCard],
  ['public community', OpenVoteCard],
  ['conversation', VoteBar]
])('the %s vote block is marked as an example and cannot be used', (_, component) => {
  render(component);

  expect(screen.getByText('Site da cooperativa')).toBeTruthy();
  expect(screen.getByText('Exemplo: a votação chega em breve')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
});
