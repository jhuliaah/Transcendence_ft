import { z } from 'zod';

export const MAX_TASK_CAPACITY = 1000;

// A missing field arrives as null from the form, so the type error needs a message too.
function text(required: string) {
  return z.string({ message: required }).trim().min(1, required);
}

function wholeNumber(label: string, min: number, max: number) {
  return text(`${label}: preencha o campo.`)
    .regex(/^\d+$/, `${label}: use um número inteiro.`)
    .transform(Number)
    .pipe(
      z.number().min(min, `${label}: o mínimo é ${min}.`).max(max, `${label}: o máximo é ${max}.`)
    );
}

// Form values arrive as strings. The same schema validates the form on the server and
// the service input, so the numbers are always whole and inside their limits.
export const projectTaskSchema = z.object({
  title: text('Informe o título da tarefa.').max(
    100,
    'O título pode ter no máximo 100 caracteres.'
  ),
  description: text('Informe a descrição da tarefa.').max(
    1000,
    'A descrição pode ter no máximo 1000 caracteres.'
  ),
  stack: text('Informe a stack da tarefa.').max(200, 'A stack pode ter no máximo 200 caracteres.'),
  capacity: wholeNumber('Capacidade', 1, MAX_TASK_CAPACITY),
  // Abstract share of future profit, in whole percent.
  percent: wholeNumber('Percentual', 1, 100)
});

export type ProjectTaskInput = z.output<typeof projectTaskSchema>;

// The share of the community in the profit of the project: a whole percent, 0 allowed. The
// minimum that the community rules require is checked when the project is submitted.
export const communityShareSchema = z.object({
  communityShare: wholeNumber('Percentual da comunidade', 0, 100)
});
