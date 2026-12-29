export const colorGroups = [
  {
    name: 'Marca',
    tokens: [
      'navy-900',
      'navy-800',
      'steel-600',
      'blue-800',
      'blue-500',
      'blue-300',
      'blue-200',
      'blue-50'
    ]
  },
  {
    name: 'Dourado',
    tokens: ['gold-900', 'gold-800', 'gold-700', 'gold-500', 'gold-300', 'gold-200', 'gold-50']
  },
  { name: 'Sucesso', tokens: ['green-700', 'green-600', 'green-500', 'green-200', 'green-50'] },
  {
    name: 'Perigo',
    tokens: ['red-900', 'red-800', 'red-700', 'red-600', 'red-500', 'red-200', 'red-50']
  },
  {
    name: 'Neutros',
    tokens: [
      'ink',
      'gray-600',
      'gray-500',
      'gray-400',
      'line',
      'surface-2',
      'surface-1',
      'surface',
      'page',
      'sand',
      'slate-body',
      'field'
    ]
  }
] as const;

export const typeScale = [
  { token: 'h1', className: 'text-h1 font-extrabold', usage: 'Título da página (h1)' },
  { token: 'display', className: 'text-display font-extrabold', usage: 'Título de tela (login)' },
  { token: 'title', className: 'text-title font-extrabold', usage: 'Título de etapa' },
  { token: 'heading', className: 'text-heading font-extrabold', usage: 'Cabeçalho' },
  {
    token: 'subheading',
    className: 'text-subheading font-extrabold',
    usage: 'Título de card'
  },
  { token: 'body', className: 'text-body', usage: 'Texto corrido' },
  { token: 'label', className: 'text-label font-bold', usage: 'Rótulo de campo' },
  { token: 'meta', className: 'text-meta', usage: 'Metadados e ajuda' },
  { token: 'micro', className: 'text-micro font-extrabold', usage: 'Badges' }
] as const;

export const radii = [
  { token: 'item', className: 'rounded-item', value: '10px' },
  { token: 'sub', className: 'rounded-sub', value: '14px' },
  { token: 'input', className: 'rounded-input', value: '16px' },
  { token: 'card', className: 'rounded-card', value: '20px' },
  { token: 'full', className: 'rounded-full', value: '9999px' }
] as const;
