# Validation inventory (issue #100)

Inventory of every place where the application receives input, and how each one is validated on the
server (the layer that decides) and in the browser (feedback only). Built by reading the code of `dev`,
and then used to fix the gaps it found (section 4). Section 5 covers the inputs that come with the open
pull requests #96 (project tasks) and #97 (voting), so they are checked before they are merged.

Server rule: the server never trusts the browser. Every form action and endpoint below validates on its
own, whether or not the page sent the HTML attributes.

## 1. Forms and actions

| Input                                      | Route                                                                    | Server validation                                                                                | Browser validation                                                                                       | Matches?                                  |
| ------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Sign up (`email`, `password`, `name`)      | `/cadastro`                                                              | `registerSchema` (zod): e-mail format and ≤ 254, password 8 to 128, name 1 to 100 (optional)     | `type=email`, `required`, `maxlength=254`; password `minlength=8`, `maxlength=128`; name `maxlength=100` | Yes                                       |
| Sign in (`email`, `password`)              | `/login`                                                                 | `loginSchema`: e-mail format and ≤ 254, password 1 to 128                                        | `type=email`, `required`, `maxlength=254`; password only `required` Yes (fixed: `maxlength=128` added)   |
| Complete profile (`name`)                  | `/completar-perfil`                                                      | `completeProfileSchema`: trimmed, 1 to 100                                                       | `required`, `maxlength=100`                                                                              | Yes                                       |
| Edit profile (`name`)                      | `/perfil/editar`                                                         | `completeProfileSchema`                                                                          | `required`, `maxlength=100`                                                                              | Yes                                       |
| Create community                           | `/communities/new`                                                       | `createCommunitySchema`: name 1 to 100, description ≤ 2000, `visibility` and `joinPolicy` enums  | `required` and `maxlength` on name and description; selects                                              | Yes                                       |
| Community settings                         | `/communities/[id]/settings`                                             | `updateCommunitySettingsSchema` (same as create)                                                 | same as create                                                                                           | Yes                                       |
| New project (`title`, `description`)       | `/communities/[id]/projects/new`                                         | `projectSchema`: title 1 to 100, description 1 to 2000                                           | `required`, `maxlength=100` and `2000`                                                                   | Yes                                       |
| Edit project                               | `/communities/[id]/projects/[projectId]/edit`                            | `projectSchema`                                                                                  | same as new                                                                                              | Yes                                       |
| Email notifications switch (`enabled`)     | `/perfil` action `emailNotifications`                                    | `emailNotificationsSchema`: only `'true'` or `'false'`                                           | Toggle                                                                                                   | Yes (now `emailNotificationsSchema`)      |
| Answer a friend request (`userId`)         | `/perfil` actions `acceptFriend`, `rejectFriend`                         | `friendAnswerSchema`: the id format, then the service checks the request exists                  | Hidden field                                                                                             | Yes (now `friendAnswerSchema`, id format) |
| Friendship actions                         | `/perfil/[id]` actions `request`, `accept`, `reject`, `cancel`, `remove` | The id comes from the URL; the service checks the user exists and the relation allows the action | Buttons                                                                                                  | No format check                           |
| Join, cancel, accept or decline invitation | `/communities/[id]` actions                                              | Ids from the URL and the session; the service checks state and permission                        | Buttons                                                                                                  | No format check                           |
| Search communities (`q`)                   | `/` (query string)                                                       | Trimmed and cut to `MAX_QUERY_LENGTH`                                                            | `maxlength=100`                                                                                          | Yes                                       |
| Return path (`next`)                       | login, sign up, complete profile, Google                                 | `safeReturnPath`: internal paths only                                                            | none                                                                                                     | Yes                                       |

## 2. JSON endpoints

| Endpoint                                                                    | Body or params           | Server validation                                                                                                                                          |
| --------------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /communities/[id]/invitations`                                        | `{ invitedUserId }`      | `createCommunityInvitationSchema`: the id format (20 to 40 lowercase letters and digits), messages in Portuguese. An unknown id still fails in the service |
| `POST /communities/[id]/join-request`, `DELETE`                             | URL params               | Service checks existence, state and permission                                                                                                             |
| `POST /communities/[id]/join-requests/[requestId]/approve` and `reject`     | URL params               | Service checks permission and that the request is pending                                                                                                  |
| `DELETE /communities/[id]`, `POST .../leave`, `DELETE .../members/[userId]` | URL params               | Service checks role and state                                                                                                                              |
| `POST /communities/invitations/[invitationId]/accept`, `reject`, `revoke`   | URL params               | Service checks ownership and state                                                                                                                         |
| `POST /notificacoes/[id]/read`, `POST /notificacoes/read-all`               | URL param, session       | Service only touches the notifications of the session user                                                                                                 |
| `POST /logout`                                                              | none                     | Revokes the current session                                                                                                                                |
| Google callback `/login/google/callback`                                    | `code`, `state`, `error` | State and PKCE are checked before anything is trusted                                                                                                      |

## 3. Chat (WebSocket `/ws`)

Not zod: `validateEventShape` (`src/lib/chat/validate.ts`) checks the event kind (only 1 is accepted), the
tags (shape, count, exactly one community tag, an optional reply tag, both with the id pattern) and the
content (a non-empty string, trimmed, at most `MAX_CONTENT_CHARS`, counted in characters, not UTF-16
units). The server also checks active membership, that the replied event exists in the same community,
the size of the frame and the rate limit. The author and the time are always set by the server.

## 4. Gaps found and what was done

| #   | Gap                                                                                                     | Status                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Sign in password field had no `maxlength=128`, while the server refuses longer passwords                | Fixed: `maxlength={128}` on the field                                                                                                                        |
| 2   | Invitation schema accepted any non-empty string and had an English message                              | Fixed: id format check and messages in Portuguese, with tests                                                                                                |
| 3   | The `perfil` actions (`userId`, `enabled`) validated by hand                                            | Fixed: `friendAnswerSchema` and `emailNotificationsSchema` in `src/lib/schemas/profile.ts`, with tests                                                       |
| 4   | Ids in URLs are not format-checked before reaching the database                                         | Not changed, on purpose: a wrong id ends in "not found" and nothing is written. Ids that come in a body or a form are checked (items 2 and 3)                |
| 5   | `project.ts` had no test file, and the limits were only tested one past the edge                        | Fixed: `project.test.ts` and `limits.test.ts` try each limit at the value that passes and one past it (e-mail 254, password 8 and 128, names 100, text 2000) |
| 6   | The browser shows its own native message when an HTML constraint fails, the server one when it does not | Not changed: the browser message is only feedback; the server message is always shown when the form reaches it. The limits are the same on both sides        |

How the error reaches the person: sign up, complete profile, edit profile, create and edit community and
project show the first message of the schema under the field that failed. Sign in shows one generic
message on purpose (it does not say whether the e-mail exists). The `perfil` actions show a generic
message, because their fields are hidden. No message shows an internal detail, a stack or an id.

## 5. Added by open pull requests (not in `dev` yet)

These inputs arrive with #96 and #97. Their schemas already have tests in those branches. What still has to
be done there is listed in the last column.

| Input                                                         | Route                                          | Server validation                                                                                                                            | To do in the pull request                                                                                                                           |
| ------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task (`title`, `description`, `stack`, `capacity`, `percent`) | `/communities/[id]/projects/[projectId]/tasks` | `projectTaskSchema`; capacity 1 to 1000, percent 1 to 100, whole numbers; database `CHECK`s as well                                          | #96: the messages of `projectTaskSchema` are in English ("Title is required") and the page shows them: translate                                    |
| Community share (`communityShare`)                            | same page, action `share`                      | `communityShareSchema`, whole number 0 to 100; database `CHECK`                                                                              | #96: same, the messages are in English                                                                                                              |
| Submit a project                                              | `.../submit`                                   | Title, description and the 100% distribution are checked again on the server; the problems are in Portuguese                                 | none                                                                                                                                                |
| Vote (`proposalId`, `choice`, `objection`, `comment`)         | `/communities/[id]` action `vote`              | `voteContentSchema`: a No needs the objection (`change` or `veto`) and a comment of 1 to 1000 characters; the database also checks the shape | #97: the schema message "Comment is required" is not shown to the person (the page shows a Portuguese sentence), but it should be in Portuguese too |
| Reply to a message (`replyTo`)                                | WebSocket `/ws`                                | `validateEventShape`: the reply tag has the id pattern, and the replied event must exist in the same community                               | none                                                                                                                                                |
