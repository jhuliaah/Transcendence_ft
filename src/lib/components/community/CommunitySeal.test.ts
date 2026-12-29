import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import CommunitySeal from './CommunitySeal.svelte';

function seal(id: string, name: string) {
  return render(CommunitySeal, { id, name }).container.querySelector('span')!;
}

describe('CommunitySeal', () => {
  it('shows up to two initials', () => {
    expect(seal('c1', 'Comunidade Demo da Vila').textContent?.trim()).toBe('CD');
    expect(seal('c1', 'horta').textContent?.trim()).toBe('H');
  });

  it('takes its color from the id, not from the name', () => {
    expect(seal('c1', 'Antes').className).toBe(seal('c1', 'Depois').className);
  });
});
