import { z } from 'zod';

export const projectSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(100),
  description: z.string().trim().min(1, 'Description is required').max(2000)
});

export type ProjectInput = z.infer<typeof projectSchema>;
