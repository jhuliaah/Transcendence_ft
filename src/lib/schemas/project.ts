import { z } from 'zod';

export const projectSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Informe o título do projeto.')
    .max(100, 'O título pode ter no máximo 100 caracteres.'),
  description: z
    .string()
    .trim()
    .min(1, 'Informe a descrição do projeto.')
    .max(2000, 'A descrição pode ter no máximo 2000 caracteres.')
});

export type ProjectInput = z.infer<typeof projectSchema>;
