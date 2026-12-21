# Validation inventory (issue #100)

Inventory of every place where the application receives input, and how each one is validated on the
server (the layer that decides) and in the browser (feedback only). Built by reading the code of `dev`.
Nothing here changes behavior: it lists what exists and what is missing, so the team can decide what to fix.

Server rule: the server never trusts the browser. Every form action and endpoint below validates on its
own, whether or not the page sent the HTML attributes.

## 1. Forms and actions

| Input                                      | Route                                                                    | Server validation                                                                                | Browser validation                                                                                       | Matches?                                      |
| ------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Sign up (`email`, `password`, `name`)      | `/cadastro`                                                              | `registerSchema` (zod): e-mail format and ≤ 254, password 8 to 128, name 1 to 100 (optional)     | `type=email`, `required`, `maxlength=254`; password `minlength=8`, `maxlength=128`; name `maxlength=100` | Yes                                           |
| Sign in (`email`, `password`)              | `/login`                                                                 | `loginSchema`: e-mail format and ≤ 254, password 1 to 128                                        | `type=email`, `required`, `maxlength=254`; password only `required`                                      | Gap: no `maxlength=128` on the password field |
| Complete profile (`name`)                  | `/completar-perfil`                                                      | `completeProfileSchema`: trimmed, 1 to 100                                                       | `required`, `maxlength=100`                                                                              | Yes                                           |
| Edit profile (`name`)                      | `/perfil/editar`                                                         | `completeProfileSchema`                                                                          | `required`, `maxlength=100`                                                                              | Yes                                           |
| Create community                           | `/communities/new`                                                       | `createCommunitySchema`: name 1 to 100, description ≤ 2000, `visibility` and `joinPolicy` enums  | `required` and `maxlength` on name and description; selects                                              | Yes                                           |
| Community settings                         | `/communities/[id]/settings`                                             | `updateCommunitySettingsSchema` (same as create)                                                 | same as create                                                                                           | Yes                                           |
| New project (`title`, `description`)       | `/communities/[id]/projects/new`                                         | `projectSchema`: title 1 to 100, description 1 to 2000                                           | `required`, `maxlength=100` and `2000`                                                                   | Yes                                           |
| Edit project                               | `/communities/[id]/projects/[projectId]/edit`                            | `projectSchema`                                                                                  | same as new                                                                                              | Yes                                           |
| Email notifications switch (`enabled`)     | `/perfil` action `emailNotifications`                                    | Manual check: only `'true'` or `'false'`                                                         | Toggle                                                                                                   | Matches, but not zod                          |
| Answer a friend request (`userId`)         | `/perfil` actions `acceptFriend`, `rejectFriend`                         | Manual check: non-empty string, then the service checks the request exists                       | Hidden field                                                                                             | Not zod, no format check                      |
| Friendship actions                         | `/perfil/[id]` actions `request`, `accept`, `reject`, `cancel`, `remove` | The id comes from the URL; the service checks the user exists and the relation allows the action | Buttons                                                                                                  | No format check                               |
| Join, cancel, accept or decline invitation | `/communities/[id]` actions                                              | Ids from the URL and the session; the service checks state and permission                        | Buttons                                                                                                  | No format check                               |
| Search communities (`q`)                   | `/` (query string)                                                       | Trimmed and cut to `MAX_QUERY_LENGTH`                                                            | `maxlength=100`                                                                                          | Yes                                           |
| Return path (`next`)                       | login, sign up, complete profile, Google                                 | `safeReturnPath`: internal paths only                                                            | none                                                                                                     | Yes                                           |

## 2. JSON endpoints

| Endpoint                                                                    | Body or params           | Server validation                                                                                                                         |
| --------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /communities/[id]/invitations`                                        | `{ invitedUserId }`      | `createCommunityInvitationSchema`: non-empty string only (no format check; an unknown id fails in the service). The message is in English |
| `POST /communities/[id]/join-request`, `DELETE`                             | URL params               | Service checks existence, state and permission                                                                                            |
| `POST /communities/[id]/join-requests/[requestId]/approve` and `reject`     | URL params               | Service checks permission and that the request is pending                                                                                 |
| `DELETE /communities/[id]`, `POST .../leave`, `DELETE .../members/[userId]` | URL params               | Service checks role and state                                                                                                             |
| `POST /communities/invitations/[invitationId]/accept`, `reject`, `revoke`   | URL params               | Service checks ownership and state                                                                                                        |
| `POST /notificacoes/[id]/read`, `POST /notificacoes/read-all`               | URL param, session       | Service only touches the notifications of the session user                                                                                |
| `POST /logout`                                                              | none                     | Revokes the current session                                                                                                               |
| Google callback `/login/google/callback`                                    | `code`, `state`, `error` | State and PKCE are checked before anything is trusted                                                                                     |

## 3. Chat (WebSocket `/ws`)

Not zod: `validateEventShape` (`src/lib/chat/validate.ts`) checks the event kind (only 1 is accepted), the
tags (shape, count, exactly one community tag, an optional reply tag, both with the id pattern) and the
content (a non-empty string, trimmed, at most `MAX_CONTENT_CHARS`, counted in characters, not UTF-16
units). The server also checks active membership, that the replied event exists in the same community,
the size of the frame and the rate limit. The author and the time are always set by the server.

## 4. Gaps found

1. **Password length on sign in:** the field has no `maxlength=128`, while the server refuses longer
   passwords. Harmless (the server answers with a clear message), but it is the only visible mismatch.
2. **Invitation schema:** `invitedUserId` accepts any non-empty string and its message is in English.
   It should use the id pattern and a message in Portuguese, like the other schemas.
3. **Ad-hoc validation:** the `perfil` actions (`userId`, `enabled`) validate by hand instead of with zod.
   They are safe, but they do not follow the pattern of the rest of the code.
4. **Ids in URLs are not format-checked** before reaching the database. A wrong id ends in "not found", so
   there is no security problem; a format check would only save a query.
5. **Schema tests:** `auth`, `community` and `profile` have test files; `project.ts` has none. Boundary tests (exactly 100, 101, 254, 255, 8 and 7 characters) should be listed per field.
6. **Error messages from the server vs. the browser:** the browser shows its own native message when an
   HTML constraint fails, and the server message when it does not. The wording differs between the two.

## 5. Added by open pull requests (not in `dev` yet)

| Input                                                         | Route                                          | Server validation                                                                                                                            |
| ------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Task (`title`, `description`, `stack`, `capacity`, `percent`) | `/communities/[id]/projects/[projectId]/tasks` | `projectTaskSchema`; capacity ≥ 1, percent 1 to 100; database `CHECK`s as well                                                               |
| Community share (`communityShare`)                            | same page, action `share`                      | `communityShareSchema`, 0 to 100; database `CHECK`                                                                                           |
| Submit a project                                              | `.../submit`                                   | Title, description and the 100% distribution are checked again on the server                                                                 |
| Vote (`proposalId`, `choice`, `objection`, `comment`)         | `/communities/[id]` action `vote`              | `voteContentSchema`: a No needs the objection (`change` or `veto`) and a comment of 1 to 1000 characters; the database also checks the shape |
