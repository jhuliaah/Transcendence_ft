import { z } from 'zod';

export const MAX_TASK_CAPACITY = 1000;

function wholeNumber(label: string, min: number, max: number) {
  return z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .regex(/^\d+$/, `${label} must be a whole number`)
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, `${label} must be at least ${min}`)
        .max(max, `${label} must be at most ${max}`)
    );
}

// Form values arrive as strings. The same schema validates the form on the server and
// the service input, so the numbers are always whole and inside their limits.
export const projectTaskSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(100),
  description: z.string().trim().min(1, 'Description is required').max(1000),
  stack: z.string().trim().min(1, 'Stack is required').max(200),
  capacity: wholeNumber('Capacity', 1, MAX_TASK_CAPACITY),
  // Abstract share of future profit, in whole percent.
  percent: wholeNumber('Percent', 1, 100)
});

export type ProjectTaskInput = z.output<typeof projectTaskSchema>;

// The share of the community in the profit of the project: a whole percent, 0 allowed. The
// minimum that the community rules require is checked when the project is submitted.
export const communityShareSchema = z.object({
  communityShare: z
    .string()
    .trim()
    .min(1, 'Community share is required')
    .regex(/^\d+$/, 'Community share must be a whole number')
    .transform(Number)
    .pipe(
      z
        .number()
        .min(0, 'Community share must be at least 0')
        .max(100, 'Community share must be at most 100')
    )
});
