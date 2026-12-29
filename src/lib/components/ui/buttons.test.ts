import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import Button from './Button.svelte';
import FilterChip from './FilterChip.svelte';
import IconButton from './IconButton.svelte';
import NavRow from './NavRow.svelte';
import { textSnippet } from './test-utils';

describe('Button', () => {
  it('renders a button of type button by default', () => {
    render(Button, { children: textSnippet('Salvar') });

    const button = screen.getByRole('button', { name: 'Salvar' });

    expect(button.getAttribute('type')).toBe('button');
    expect(button.className).toContain('bg-navy-900');
  });

  it('applies the variant, size and block classes', () => {
    render(Button, {
      variant: 'accent',
      size: 'lg',
      block: true,
      children: textSnippet('Avançar')
    });

    const button = screen.getByRole('button', { name: 'Avançar' });

    expect(button.className).toContain('bg-gold-500');
    expect(button.className).toContain('h-[54px]');
    expect(button.className).toContain('w-full');
  });

  it('calls onclick and forwards native attributes', async () => {
    const onclick = vi.fn();
    render(Button, { type: 'submit', onclick, children: textSnippet('Enviar') });

    const button = screen.getByRole('button', { name: 'Enviar' });
    await fireEvent.click(button);

    expect(onclick).toHaveBeenCalledOnce();
    expect(button.getAttribute('type')).toBe('submit');
  });

  it('is disabled and busy while loading', () => {
    render(Button, { loading: true, children: textSnippet('Salvando') });

    const button = screen.getByRole('button', { name: 'Salvando' });

    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
  });

  it('renders a link when href is given', () => {
    render(Button, { href: '/perfil' as never, children: textSnippet('Perfil') });

    const link = screen.getByRole('link', { name: 'Perfil' });

    expect(link.getAttribute('href')).toBe('/perfil');
    expect(link.hasAttribute('type')).toBe(false);
  });
});

describe('IconButton', () => {
  it('uses the label as accessible name', async () => {
    const onclick = vi.fn();
    render(IconButton, { icon: 'close', label: 'Fechar', onclick });

    await fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(onclick).toHaveBeenCalledOnce();
  });
});

describe('FilterChip', () => {
  it('toggles aria-pressed when clicked', async () => {
    render(FilterChip, { children: textSnippet('Em votação') });

    const chip = screen.getByRole('button', { name: 'Em votação' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');

    await fireEvent.click(chip);

    expect(chip.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('NavRow', () => {
  it('renders a button with a chevron by default', async () => {
    const onclick = vi.fn();
    render(NavRow, { label: 'Avisos', onclick });

    await fireEvent.click(screen.getByRole('button', { name: 'Avisos' }));

    expect(onclick).toHaveBeenCalledOnce();
  });

  it('renders a link when href is given', () => {
    render(NavRow, { label: 'Privacidade', href: '/privacidade' as never });

    expect(screen.getByRole('link', { name: 'Privacidade' }).getAttribute('href')).toBe(
      '/privacidade'
    );
  });
});
