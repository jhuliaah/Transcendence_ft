import { z } from 'zod';

export const registerSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Informe um e-mail válido.')
    .max(254, 'O e-mail pode ter no máximo 254 caracteres.'),
  password: z
    .string()
    .min(8, 'A senha precisa ter pelo menos 8 caracteres.')
    .max(128, 'A senha pode ter no máximo 128 caracteres.'),
  name: z
    .string()
    .trim()
    .min(1, 'Informe o seu nome.')
    .max(100, 'O nome pode ter no máximo 100 caracteres.')
    .optional()
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Informe um e-mail válido.')
    .max(254, 'O e-mail pode ter no máximo 254 caracteres.'),
  password: z.string().min(1, 'Informe a sua senha.').max(128)
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
