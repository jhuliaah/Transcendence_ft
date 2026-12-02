export const GOOGLE_STATE_COOKIE = 'google_oauth_state';
export const GOOGLE_VERIFIER_COOKIE = 'google_code_verifier';
export const PROFILE_NAME_HINT_COOKIE = 'profile_name_hint';

// Os cookies temporários do OAuth só são enviados para /login/google/*.
export const OAUTH_COOKIE_PATH = '/login/google';
export const OAUTH_COOKIE_MAX_AGE = 60 * 10;
