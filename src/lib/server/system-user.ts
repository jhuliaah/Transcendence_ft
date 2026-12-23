// The system user "Arenium" signs the events the server writes by itself (rules and results).
// It is created by a migration, has no password and an e-mail that can never receive mail, and
// belongs to no community, so nobody signs in as it and it never votes.
export const ARENIUM_USER_ID = 'arenium-system-user';
