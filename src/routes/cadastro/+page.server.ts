import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { registerSchema } from '../../lib/schemas/auth';
import { returnQuery, safeReturnPath } from '../../lib/return-path';
import { registerUser } from '../../lib/server/services/auth';

export const load: PageServerLoad = ({ url }) => ({
  next: returnQuery(safeReturnPath(url.searchParams.get('next')))
});

export const actions: Actions = {
  default: async ({ request }) => {
    const formData = await request.formData();

    const email = formData.get('email');
    const password = formData.get('password');
    const name = formData.get('name');

    const values = {
      email: typeof email === 'string' ? email : '',
      name: typeof name === 'string' ? name : ''
    };

    const input = {
      email: values.email,
      password: typeof password === 'string' ? password : '',
      name: values.name.trim() || undefined
    };

    const parsed = registerSchema.safeParse(input);

    if (!parsed.success) {
      return fail(400, {
        success: false,
        errors: parsed.error.flatten().fieldErrors,
        values
      });
    }

    let result;

    try {
      result = await registerUser(parsed.data);
    } catch (error) {
      console.error('Registration failed:', error);

      return fail(500, {
        success: false,
        message: 'Algo deu errado. Tente de novo.',
        values
      });
    }

    if (!result.success) {
      if (result.reason === 'EMAIL_ALREADY_EXISTS') {
        return fail(409, {
          success: false,
          message: 'Já existe uma conta com este e-mail.',
          values
        });
      }

      return fail(400, {
        success: false,
        message: 'Os dados enviados são inválidos.',
        values
      });
    }

    return {
      success: true,
      message: 'Conta criada. Agora você já pode entrar.'
    };
  }
};
