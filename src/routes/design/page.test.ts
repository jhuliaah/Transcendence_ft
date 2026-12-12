import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { iconNames } from '#lib/design/icons.ts';
import Page from './+page.svelte';

describe('design system page', () => {
  it('documents colors, typography, icons and components', () => {
    render(Page);

    expect(screen.getByRole('heading', { level: 1, name: 'Design system' })).toBeTruthy();

    for (const section of [
      'Cores',
      'Tipografia',
      'Raios e sombras',
      'Ícones',
      'Botões',
      'Campos',
      'Seleção',
      'Feedback',
      'Estrutura'
    ]) {
      expect(screen.getByRole('heading', { level: 2, name: section })).toBeTruthy();
    }

    for (const name of iconNames) {
      expect(screen.getByText(name)).toBeTruthy();
    }
  });
});
