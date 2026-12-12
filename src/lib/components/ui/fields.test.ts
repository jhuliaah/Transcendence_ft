import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import SearchInput from './SearchInput.svelte';
import Select from './Select.svelte';
import TextArea from './TextArea.svelte';
import TextField from './TextField.svelte';

describe('TextField', () => {
  it('links the label to the input', () => {
    render(TextField, { label: 'Nome', name: 'name', required: true });

    const input = screen.getByLabelText('Nome') as HTMLInputElement;

    expect(input.name).toBe('name');
    expect(input.required).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });

  it('shows the hint and describes the input with it', () => {
    render(TextField, { label: 'Senha', hint: 'Pelo menos 8 caracteres.' });

    const input = screen.getByLabelText('Senha');
    const hint = screen.getByText('Pelo menos 8 caracteres.');

    expect(input.getAttribute('aria-describedby')).toBe(hint.id);
  });

  it('marks the input as invalid and shows the error instead of the hint', () => {
    render(TextField, { label: 'Cidade', hint: 'Ajuda', error: 'Confira a cidade.' });

    const input = screen.getByLabelText('Cidade');
    const error = screen.getByText('Confira a cidade.');

    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(error.id);
    expect(screen.queryByText('Ajuda')).toBeNull();
    expect(input.className).toContain('border-red-700');
  });

  it('updates its value when the user types', async () => {
    render(TextField, { label: 'Nome', value: 'Ana' });

    const input = screen.getByLabelText('Nome') as HTMLInputElement;
    expect(input.value).toBe('Ana');

    await fireEvent.input(input, { target: { value: 'Ana Souza' } });

    expect(input.value).toBe('Ana Souza');
  });
});

describe('TextArea', () => {
  it('renders a labelled textarea with the given rows', () => {
    render(TextArea, { label: 'Sobre', rows: 6 });

    expect((screen.getByLabelText('Sobre') as HTMLTextAreaElement).rows).toBe(6);
  });
});

describe('Select', () => {
  const options = [
    { value: 'SP', label: 'São Paulo' },
    { value: 'RJ', label: 'Rio de Janeiro' }
  ];

  it('renders the placeholder and the options', () => {
    render(Select, { label: 'Estado', options, placeholder: 'Selecione' });

    const select = screen.getByLabelText('Estado') as HTMLSelectElement;

    expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
      'Selecione',
      'São Paulo',
      'Rio de Janeiro'
    ]);
    expect(select.options[0].disabled).toBe(true);
  });

  it('shows the error', () => {
    render(Select, { label: 'Estado', options, error: 'Escolha um estado.' });

    expect(screen.getByLabelText('Estado').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Escolha um estado.')).toBeTruthy();
  });
});

describe('SearchInput', () => {
  it('is a search field with an accessible name', () => {
    render(SearchInput, { label: 'Buscar comunidades' });

    const input = screen.getByRole('searchbox', { name: 'Buscar comunidades' });

    expect(input.getAttribute('placeholder')).toBe('Buscar');
  });
});
