import sharp from 'sharp';
import { AVATAR_MESSAGES, detectImageType, MAX_AVATAR_BYTES } from '../../avatar/rules';
import { getPrisma } from '../db';

export type AvatarResult = { ok: true } | { ok: false; error: keyof typeof AVATAR_MESSAGES };

const EXPECTED_FORMATS = {
  'image/png': 'png',
  'image/jpeg': 'jpeg',
  'image/webp': 'webp'
} as const;

async function isValidImage(data: Uint8Array, mimeType: keyof typeof EXPECTED_FORMATS) {
  try {
    const image = sharp(Buffer.from(data), {
      failOn: 'error',
      limitInputPixels: 16_000_000
    });

    const metadata = await image.metadata();

    if (metadata.format !== EXPECTED_FORMATS[mimeType] || !metadata.width || !metadata.height) {
      return false;
    }

    // metadata() reads the header. Processing the image forces Sharp to decode the pixels,
    // detecting truncated or otherwise corrupted files that only have a valid signature.
    await image.resize(1, 1, { fit: 'inside' }).toBuffer();

    return true;
  } catch {
    return false;
  }
}

export async function saveAvatar(userId: string, file: File): Promise<AvatarResult> {
  if (file.size === 0) return { ok: false, error: 'missing' };
  if (file.size > MAX_AVATAR_BYTES) return { ok: false, error: 'too_large' };

  const data = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectImageType(data);

  if (!mimeType || !(await isValidImage(data, mimeType))) {
    return { ok: false, error: 'not_image' };
  }

  // The number changes on every upload, so the browser can keep each version forever.
  const avatarUrl = `/avatars/${userId}?v=${Date.now()}`;
  const prisma = getPrisma();

  await prisma.$transaction([
    prisma.userAvatar.upsert({
      where: { userId },
      create: { userId, mimeType, data },
      update: { mimeType, data }
    }),
    prisma.user.update({ where: { id: userId }, data: { avatarUrl }, select: { id: true } })
  ]);

  return { ok: true };
}

// Back to the default avatar: the initial of the name.
export async function removeAvatar(userId: string): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction([
    prisma.userAvatar.deleteMany({ where: { userId } }),
    prisma.user.update({ where: { id: userId }, data: { avatarUrl: null }, select: { id: true } })
  ]);
}

export function getAvatar(userId: string) {
  return getPrisma().userAvatar.findUnique({
    where: { userId },
    select: { mimeType: true, data: true }
  });
}
