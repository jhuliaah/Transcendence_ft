import { z } from 'zod';
import { ID_PATTERN } from '../chat/validate';

// An id of a record that arrives in a form field.
export const idSchema = z.string().regex(ID_PATTERN);
