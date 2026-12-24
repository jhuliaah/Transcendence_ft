import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAvatar } from '../../../lib/server/services/avatar';

// Only for people who are logged in, like the pages that show these photos.
export const GET: RequestHandler = async ({ locals, params }) => {
  if (!locals.user) error(401, 'Entre para ver esta imagem.');

  const avatar = await getAvatar(params.userId);
  if (!avatar) error(404, 'Imagem não encontrada');

  return new Response(new Uint8Array(avatar.data), {
    headers: {
      'content-type': avatar.mimeType,
      // The address carries a version, so a new photo is a new address.
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff'
    }
  });
};
