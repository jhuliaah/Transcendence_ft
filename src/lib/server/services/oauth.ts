import { Prisma } from '../generated/prisma/client';
import { getPrisma } from '../db';
import type { GoogleProfile } from '../oauth/google';

const GOOGLE_PROVIDER = 'google';

type OAuthUser = {
  id: string;
  email: string;
  name: string | null;
};

export type GoogleSignInResult =
  | {
      success: true;
      user: OAuthUser;
      isNewUser: boolean;
    }
  | {
      success: false;
      reason: 'EMAIL_NOT_VERIFIED';
    };

const userSelect = {
  id: true,
  email: true,
  name: true
} as const;

export async function signInWithGoogle(profile: GoogleProfile): Promise<GoogleSignInResult> {
  if (!profile.emailVerified) {
    return { success: false, reason: 'EMAIL_NOT_VERIFIED' };
  }

  try {
    return await findOrCreateGoogleUser(profile);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return findOrCreateGoogleUser(profile);
    }

    throw error;
  }
}

async function findOrCreateGoogleUser(profile: GoogleProfile): Promise<GoogleSignInResult> {
  const email = profile.email.toLowerCase();

  return getPrisma().$transaction(async (tx) => {
    const linkedAccount = await tx.oAuthAccount.findUnique({
      where: {
        provider_providerUserId: {
          provider: GOOGLE_PROVIDER,
          providerUserId: profile.sub
        }
      },
      select: {
        user: { select: userSelect }
      }
    });

    if (linkedAccount) {
      return { success: true, user: linkedAccount.user, isNewUser: false };
    }

    const existingUser = await tx.user.findUnique({
      where: { email },
      select: userSelect
    });

    if (existingUser) {
      await tx.oAuthAccount.create({
        data: {
          provider: GOOGLE_PROVIDER,
          providerUserId: profile.sub,
          userId: existingUser.id
        }
      });

      return { success: true, user: existingUser, isNewUser: false };
    }

    const user = await tx.user.create({
      data: {
        email,
        oauthAccounts: {
          create: {
            provider: GOOGLE_PROVIDER,
            providerUserId: profile.sub
          }
        }
      },
      select: userSelect
    });

    return { success: true, user, isNewUser: true };
  });
}
