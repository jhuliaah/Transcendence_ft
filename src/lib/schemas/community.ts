import { z } from 'zod';
import { ID_PATTERN } from '../chat/validate';

export const createCommunitySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Informe o nome da comunidade.')
    .max(100, 'O nome pode ter no máximo 100 caracteres.'),
  description: z
    .string()
    .trim()
    .max(2000, 'A descrição pode ter no máximo 2000 caracteres.')
    .optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
  joinPolicy: z.enum(['OPEN', 'APPROVAL'])
});

export type CreateCommunityInput = z.infer<typeof createCommunitySchema>;

// Editing settings accepts exactly the same fields and limits as creation.
export const updateCommunitySettingsSchema = createCommunitySchema;

export type UpdateCommunitySettingsInput = z.infer<typeof updateCommunitySettingsSchema>;
export const createCommunityInvitationSchema = z.object({
  invitedUserId: z
    .string()
    .trim()
    .min(1, 'Informe o usuário que será convidado.')
    .regex(ID_PATTERN, 'Informe um usuário válido.')
});

export type CreateCommunityInvitationInput = z.infer<typeof createCommunityInvitationSchema>;

export const invitationCandidatesQuerySchema = z.string().trim().max(100);
