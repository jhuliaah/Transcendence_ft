import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import VotingProgress from './VotingProgress.svelte';

const props = { eligible: 10, requiredVotes: 5, yes: 0, no: 0, open: true };

const bar = (name: string) => screen.getByRole('progressbar', { name });
const status = () => screen.getByTestId('quorum-status').textContent?.replace(/\s+/g, ' ').trim();

describe('VotingProgress', () => {
  it('shows an empty quorum and no distribution without votes', () => {
    render(VotingProgress, props);

    expect(status()).toBe('Faltam 5 votos para o quórum: 0 de 10 membros já votaram');
    expect(bar('Progresso do quórum').getAttribute('aria-valuenow')).toBe('0');
    expect(screen.getByTestId('no-votes').textContent?.trim()).toBe('Nenhum voto ainda.');
    expect(screen.queryByTestId('vote-distribution')).toBeNull();
  });

  it('shows the turnout and the two choices apart', () => {
    render(VotingProgress, { ...props, yes: 3, no: 1 });

    expect(status()).toContain('Falta 1 voto para o quórum');
    expect(bar('Progresso do quórum').getAttribute('aria-valuenow')).toBe('80');
    expect(bar('Votos Sim').getAttribute('aria-valuenow')).toBe('75');
    expect(bar('Votos Não').getAttribute('aria-valuenow')).toBe('25');
  });

  it('says that reaching the quorum does not approve', () => {
    render(VotingProgress, { ...props, no: 5 });

    expect(status()).toBe('Quórum atingido: 5 de 10 membros já votaram');
    expect(screen.getByText(/O quórum não aprova a proposta/)).toBeTruthy();
  });

  it('describes a voting that closed without quorum', () => {
    render(VotingProgress, { ...props, yes: 1, open: false });

    expect(status()).toBe('Quórum não atingido (mínimo: 5): 1 de 10 membros já votou');
    expect(screen.queryByText(/O quórum não aprova/)).toBeNull();
  });
});
