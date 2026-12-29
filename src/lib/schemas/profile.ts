import { z } from 'zod';
import { ID_PATTERN } from '../chat/validate';

export const completeProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Informe como você quer ser chamado.')
    .max(100, 'O nome pode ter no máximo 100 caracteres.')
});

export type CompleteProfileInput = z.infer<typeof completeProfileSchema>;

// The other person in a friend request answered from the list on the profile page.
export const friendAnswerSchema = z.object({
  userId: z.string().trim().regex(ID_PATTERN, 'Pedido inválido.')
});

export type FriendAnswerInput = z.infer<typeof friendAnswerSchema>;

// The switch sends the text "true" or "false"; anything else is refused.
export const emailNotificationsSchema = z.object({
  enabled: z.enum(['true', 'false'], { message: 'Valor inválido.' }).transform((v) => v === 'true')
});

export type EmailNotificationsInput = z.infer<typeof emailNotificationsSchema>;
