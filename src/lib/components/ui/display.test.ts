import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Alert from './Alert.svelte';
import Avatar from './Avatar.svelte';
import Badge from './Badge.svelte';
import Card from './Card.svelte';
import Divider from './Divider.svelte';
import EmptyState from './EmptyState.svelte';
import Icon from './Icon.svelte';
import ProgressBar from './ProgressBar.svelte';
import { textSnippet } from './test-utils';

describe('Icon', () => {
  it('is hidden from assistive technology by default', () => {
    const { container } = render(Icon, { name: 'search' });

    const svg = container.querySelector('svg');

    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.querySelectorAll('path')).toHaveLength(2);
  });

  it('becomes an image with a title when labelled', () => {
    render(Icon, { name: 'alert', label: 'Atenção', size: 32 });

    const icon = screen.getByRole('img', { name: 'Atenção' });

    expect(icon.getAttribute('width')).toBe('32');
    expect(icon.querySelector('title')?.textContent).toBe('Atenção');
  });
});

describe('Avatar', () => {
  it.each([
    ['Júlia Almeida', 'JA'],
    ['rafael', 'R'],
    ['Ana Maria Souza', 'AM'],
    ['   ', '?']
  ])('shows the initials of %j as %s', (name, initials) => {
    const { container } = render(Avatar, { name });

    expect(container.textContent?.trim()).toBe(initials);
  });
});

describe('Badge', () => {
  it('applies the tone classes', () => {
    render(Badge, { tone: 'success', children: textSnippet('Membro') });

    expect(screen.getByText('Membro').parentElement?.className).toContain('bg-green-50');
  });
});

describe('Card', () => {
  it('renders the header, content and footer snippets', () => {
    const { container } = render(Card, {
      as: 'section',
      header: textSnippet('Título'),
      children: textSnippet('Conteúdo'),
      footer: textSnippet('Rodapé')
    });

    expect(container.querySelector('section')).not.toBeNull();
    expect(screen.getByText('Título')).toBeTruthy();
    expect(screen.getByText('Conteúdo')).toBeTruthy();
    expect(screen.getByText('Rodapé')).toBeTruthy();
  });
});

describe('ProgressBar', () => {
  it.each([
    [42, '42'],
    [130, '100'],
    [-5, '0']
  ])('clamps %d to %s%%', (value, expected) => {
    render(ProgressBar, { label: 'Arrecadação', value });

    expect(
      screen.getByRole('progressbar', { name: 'Arrecadação' }).getAttribute('aria-valuenow')
    ).toBe(expected);
  });
});

describe('Alert', () => {
  it('uses the alert role for danger', () => {
    render(Alert, { tone: 'danger', children: textSnippet('Falhou') });

    expect(screen.getByRole('alert').textContent).toContain('Falhou');
  });

  it('uses the status role for other tones', () => {
    render(Alert, { tone: 'success', title: 'Pronto' });

    expect(screen.getByRole('status').textContent).toContain('Pronto');
  });
});

describe('Divider', () => {
  it('renders a labelled separator', () => {
    render(Divider, { label: 'ou use' });

    expect(screen.getByRole('separator').textContent).toContain('ou use');
  });

  it('renders a plain rule without label', () => {
    const { container } = render(Divider);

    expect(container.querySelector('hr')).not.toBeNull();
  });
});

describe('EmptyState', () => {
  it('shows the title, description and action', () => {
    render(EmptyState, {
      title: 'Nada por aqui.',
      description: 'Tente outra busca.',
      action: textSnippet('Criar comunidade')
    });

    expect(screen.getByText('Nada por aqui.')).toBeTruthy();
    expect(screen.getByText('Tente outra busca.')).toBeTruthy();
    expect(screen.getByText('Criar comunidade')).toBeTruthy();
  });
});
