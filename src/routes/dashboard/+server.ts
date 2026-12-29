import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

// The dashboard became the home page. The old address still works for saved links.
export const GET: RequestHandler = ({ locals }) => {
  redirect(303, locals.user ? '/' : '/login');
};
