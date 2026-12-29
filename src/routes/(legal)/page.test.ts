import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import PrivacyPage from './privacidade/+page.svelte';
import TermsPage from './termos/+page.svelte';

describe('legal pages', () => {
  it('renders the privacy policy with its main sections', () => {
    render(PrivacyPage);

    expect(screen.getByRole('heading', { level: 1, name: 'Política de Privacidade' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Quais dados coletamos/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Seus direitos/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /repositório do Arenium no GitHub/ })).toBeTruthy();
  });

  it('renders the terms of service and links back to the privacy policy', () => {
    render(TermsPage);

    expect(screen.getByRole('heading', { level: 1, name: 'Termos de Serviço' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Código aberto/ })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Política de Privacidade' }).length).toBeGreaterThan(
      0
    );
  });
});
