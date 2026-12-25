// Shared by the form and the server, so it must not import anything from the server.

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export type AvatarType = (typeof AVATAR_TYPES)[number];

export const AVATAR_MESSAGES = {
  missing: 'Escolha uma imagem.',
  too_large: 'A imagem pode ter no máximo 2 MB.',
  not_image: 'Envie uma imagem PNG, JPEG ou WebP.'
} as const;

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

function ascii(text: string): number[] {
  return [...text].map((char) => char.charCodeAt(0));
}

// The type comes from the first bytes of the file, never from its name or from what the
// browser says. SVG is left out on purpose: it can carry script.
export function detectImageType(bytes: Uint8Array): AvatarType | null {
  if (startsWith(bytes, PNG)) return 'image/png';
  if (startsWith(bytes, JPEG)) return 'image/jpeg';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
  return null;
}
