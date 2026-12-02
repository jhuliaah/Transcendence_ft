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

/**
 * Encontra ou cria o usuário de uma conta Google:
 * 1. conta Google já ligada → entra com esse usuário;
 * 2. e-mail já cadastrado → liga a conta Google a esse usuário;
 * 3. caso contrário → cria um usuário novo (sem senha e sem nome).
 */
export async function signInWithGoogle(profile: GoogleProfile): Promise<GoogleSignInResult> {
  // Só confiamos no e-mail se o Google confirmou que ele pertence à pessoa;
  // senão alguém poderia tomar a conta de outra pessoa com o mesmo e-mail.
  if (!profile.emailVerified) {
    return { success: false, reason: 'EMAIL_NOT_VERIFIED' };
  }

  try {
    return await findOrCreateGoogleUser(profile);
  } catch (error) {
    // Dois logins simultâneos podem tentar criar a mesma conta.
    // O segundo perde na restrição única e encontra o que o primeiro criou.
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
