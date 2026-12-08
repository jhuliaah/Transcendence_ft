import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import Modal from './Modal.svelte';
import { textSnippet } from './test-utils';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

describe('Modal', () => {
  it('stays closed until open is true', () => {
    const { container } = render(Modal, { title: 'Crie sua comunidade' });

    expect(container.querySelector('dialog')?.open).toBe(false);
  });

  it('opens as a labelled dialog', () => {
    render(Modal, {
      title: 'Crie sua comunidade',
      open: true,
      children: textSnippet('Formulário')
    });

    const dialog = screen.getByRole('dialog', { name: 'Crie sua comunidade' }) as HTMLDialogElement;

    expect(dialog.open).toBe(true);
    expect(screen.getByText('Formulário')).toBeTruthy();
  });

  it('closes with the close button and calls onclose', async () => {
    const onclose = vi.fn();
    render(Modal, { title: 'Crie sua comunidade', open: true, onclose });

    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    await fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(dialog.open).toBe(false);
    expect(onclose).toHaveBeenCalledOnce();
  });

  it('closes when the backdrop is clicked', async () => {
    render(Modal, { title: 'Crie sua comunidade', open: true });

    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    await fireEvent.click(dialog);

    expect(dialog.open).toBe(false);
  });
});
