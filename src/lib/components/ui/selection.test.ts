import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import SegmentedControl from './SegmentedControl.svelte';
import Toggle from './Toggle.svelte';

describe('SegmentedControl', () => {
  const options = [
    { value: 'mine', label: 'Minhas' },
    { value: 'discover', label: 'Descobrir' },
    { value: 'saved', label: 'Salvas' }
  ];

  it('renders a radio group with the selected option', () => {
    render(SegmentedControl, { label: 'Comunidades', options, value: 'mine' });

    expect(screen.getByRole('radiogroup', { name: 'Comunidades' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Minhas' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Descobrir' }).getAttribute('tabindex')).toBe('-1');
  });

  it('selects an option on click and notifies onchange', async () => {
    const onchange = vi.fn();
    render(SegmentedControl, { label: 'Comunidades', options, value: 'mine', onchange });

    await fireEvent.click(screen.getByRole('radio', { name: 'Descobrir' }));

    expect(onchange).toHaveBeenCalledWith('discover');
    expect(screen.getByRole('radio', { name: 'Descobrir' }).getAttribute('aria-checked')).toBe(
      'true'
    );
  });

  it('moves the selection with the arrow keys and wraps around', async () => {
    render(SegmentedControl, { label: 'Comunidades', options, value: 'mine' });

    await fireEvent.keyDown(screen.getByRole('radio', { name: 'Minhas' }), { key: 'ArrowLeft' });

    const saved = screen.getByRole('radio', { name: 'Salvas' });
    expect(saved.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(saved);
  });
});

describe('Toggle', () => {
  it('is a switch that flips aria-checked and notifies onchange', async () => {
    const onchange = vi.fn();
    render(Toggle, { label: 'Avisos por e-mail', checked: true, onchange });

    const toggle = screen.getByRole('switch', { name: 'Avisos por e-mail' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    await fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(onchange).toHaveBeenCalledWith(false);
  });

  it('is described by its description', () => {
    render(Toggle, { label: 'Avisos', description: 'Resumo semanal.' });

    const toggle = screen.getByRole('switch', { name: 'Avisos' });
    const description = screen.getByText('Resumo semanal.');

    expect(toggle.getAttribute('aria-describedby')).toBe(description.id);
  });
});
