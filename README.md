_This project has been created as part of the 42 curriculum by ailbezer, jhualves, ratanaka and yvieira-_

# Transcendence

## Description

Arenium is a SvelteKit application for finding people and communities, organizing groups and
projects, and communicating in real time. It uses PostgreSQL for persistent data, server-side
sessions for authentication, and a WebSocket endpoint for community chat.

**Implemented features:** Account registration, email/password and Google sign-in, logout and
protected profiles; persistent sessions; public and private communities with open or approval-based
membership; join requests, invitations, member roles, leaves and owner-only soft deletion;
participant profiles, friendships and friend requests; real-time community chat over WebSocket;
draft projects owned by community members; notifications and an unread inbox; append-only community
and friendship event history; a database health endpoint; and the Docker,
Nginx and Prisma deployment stack.

## Subject Requirements Checklist

Status reflects the current repository and documentation. “Not verified” means the requirement needs runtime or evaluator confirmation; it is not being claimed as complete based on configuration alone.

### Mandatory application requirements

| Requirement                                                                                              | Status                | Assessment                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web application with a frontend, backend, and database                                                   | Implemented           | SvelteKit provides the UI and server routes, with PostgreSQL persistence through Prisma.                                                                                                                           |
| Git usage, clear commits, contributions from all team members, and appropriate work distribution         | Partially implemented | The history contains meaningful feature commits and multiple author identities, but the identities do not clearly map to all four README logins; confirm each member’s contributions and attribution.              |
| Containerized deployment that runs with one command                                                      | Implemented           | After creating `.env` from `.env.example`, `make compose-up` builds and starts PostgreSQL, applies migrations automatically, waits for the app health check, and starts Nginx.                                     |
| Compatibility with the latest stable Google Chrome                                                       | Not verified          | The Chromium E2E suite passed; this does not verify the latest stable Google Chrome.                                                                                                                               |
| No JavaScript warnings or errors in the browser console                                                  | Not verified          | E2E passed, but browser console messages are not asserted in the Playwright suite.                                                                                                                                 |
| Accessible Privacy Policy and Terms of Service pages with relevant, non-placeholder content              | Implemented           | Public `/privacidade` and `/termos` pages are linked in the footer, explain data handling and usage rules, and link to each other.                                                                                 |
| Multiple users can use the application simultaneously without conflicts                                  | Implemented           | Simultaneous actions, two-session scenarios and a load test with 50 users are covered (see [Concurrency and real time](#concurrency-and-real-time)); two load runs had long delays, listed there as a known limit. |
| Appropriate concurrent behavior, applicable real-time updates, and no data corruption or race conditions | Implemented           | The risky flows are protected by transactions, row locks and constraints, and tested; the limits are listed in [Concurrency and real time](#concurrency-and-real-time).                                            |
| Assign the required team roles and have all members contribute to the mandatory part and modules         | Partially implemented | Main areas are listed for all four members, but the team must confirm the final role assignments and module ownership.                                                                                             |
| Ensure every team member can explain the project and their work                                          | Not verified          | The README does not record whether this has been confirmed with the team.                                                                                                                                          |

### Mandatory technical requirements

| Requirement                                                         | Status                | Assessment                                                                                                                                                   |
| ------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clear, responsive, accessible frontend across devices               | Partially implemented | Tailwind styling and labeled forms are present; full-device responsiveness and accessibility have not been verified.                                         |
| Use a CSS framework or styling solution                             | Implemented           | The application uses Tailwind CSS.                                                                                                                           |
| Keep credentials in a Git-ignored `.env` and provide `.env.example` | Implemented           | `.env` is ignored, `.env.example` is tracked, and Compose reads credentials from environment variables.                                                      |
| Clear database schema with well-defined relations                   | Implemented           | The Prisma schema defines users, sessions, OAuth accounts, communities, memberships, and community invitations with relations and constraints.               |
| Secure basic sign-up and login with salted, hashed passwords        | Implemented           | Email/password authentication uses Argon2id password hashes and server-side sessions.                                                                        |
| Validate all forms and user input in both frontend and backend      | Implemented           | Every form action and endpoint validates on the server; the pages repeat the limits in HTML. See [Input validation](#input-validation).                      |
| Use HTTPS for connections to the backend                            | Partially implemented | The Compose deployment routes browser traffic through HTTPS in Nginx; local development uses HTTP, so HTTPS is not enforced in every documented environment. |

### Minimum module points

| Requirement                               | Status      | Assessment                                                                                                                                            |
| ----------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Complete modules worth at least 14 points | Implemented | The README documents 14 points across 10 modules: 4 major modules (8 points) and 6 minor modules (6 points), subject to peer-evaluation confirmation. |

### README requirements

| Requirement                                                                 | Status                | Assessment                                                                                                                                                               |
| --------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| README at repository root with the required italicized first line           | Implemented           | This README is at the repository root and begins with the requested 42 curriculum line.                                                                                  |
| Description with project name, goal, and key features                       | Partially implemented | The name and current features are listed, but the project goal and final product scope remain open.                                                                      |
| Instructions with prerequisites and step-by-step installation and execution | Implemented           | Setup, development, Compose, migrations, and useful commands are documented.                                                                                             |
| Resources section with references and an explanation of AI usage            | Implemented           | Documentation links and the current AI usage statement are included.                                                                                                     |
| Team roles and responsibilities for every listed member                     | Partially implemented | Main areas are documented, but final responsibilities and contribution claims should be confirmed by every member.                                                       |
| Project organization, management tools, and communication channels          | Partially implemented | GitHub pull requests and feature branches are evidenced; the communication channel and internal workflow remain to be confirmed.                                         |
| Technical stack and rationale for major choices                             | Partially implemented | The technologies and uses are listed, but some choice justifications (including why PostgreSQL was selected) are not documented.                                         |
| Database structure, relationships, and key fields/types                     | Implemented           | Every table is described with its columns, types, constraints and relations, with a diagram, in [Database Schema](#database-schema).                                     |
| Complete implemented-features list, descriptions, and contributors          | Partially implemented | Google OAuth, community discovery, join-request administration, and notifications are documented; confirm attribution with the team.                                     |
| Selected modules, points, implementation, justification, and contributors   | Implemented           | The README lists 10 selected modules, their 14-point total, implementation, justification, and team members. Subject evaluation may confirm or reject individual claims. |
| Detailed individual contributions and challenges for every member           | Partially implemented | Feature and module tables attribute implemented work to ailbezer, but the individual-contributions table and challenge descriptions are still incomplete.                |

## Instructions

### Prerequisites

- Node.js v24.21.0 (LTS) and npm v11.19.0.
- Docker Engine and Docker Compose v2 to run the containerized services.
- Git to clone the repository.

### Run in development

1. Clone the repository and open its directory.
2. Install the dependencies:

   ```sh
   make install
   ```

3. Start the development database, apply migrations, and start the development server:

   ```sh
   make dev
   ```

4. Open the URL printed by Vite in the terminal (usually `http://localhost:5173`).

`make dev` requires Docker and uses the PostgreSQL test database on `localhost:5434`. The database remains running after stopping the development server. The app reads and writes user and session data in this database.

Available pages are `/` (presentation and public community search for visitors; own communities with
unread messages for signed-in users), `/cadastro` (registration), `/login`, `/completar-perfil`,
`/perfil`, `/perfil/editar` (change the name), `/perfil/<id>` (participant profile), `/communities` (community discovery),
`/communities/<id>` (community details and active-member workspace),
`/communities/<id>/projects/new` (community project draft), and `/notificacoes` (notification
inbox). The old `/dashboard` address redirects to `/`. The profile, community creation, project creation and notifications pages require
authentication. Community details are available for public communities and to active members or
users with a valid invitation for private communities. Active community members use the community
workspace for real-time chat. Active owners and admins can review pending join requests and manage
settings from the community page. Anyone else sees the public page of the community, where they can join,
ask to join, cancel the request or answer an invitation; visitors sign in first and come back to it
(`?next=`, internal paths only).

In the conversation, a project sent to a vote appears as a card (`ProposalCard.svelte`) where members vote
Yes or No in two steps and the counts, the votes and the result update live. Open votings are pinned above
the messages, drawn from the page data and not from the history (which only holds the last 50 items), so a
voting never disappears while it is open. Messages and cards can be replied to. The blocks on the home page
and the public community page (`src/lib/components/voting/`) are still design only: they show a fixed
example, marked as such, and cannot be clicked. `example.ts` says what to change when they get real data.

`POST /logout` revokes the current session, `/health` checks the
database connection, and community and friendship workflows generate persistent notifications.
Users can mark an individual notification or all notifications as read.

**Community removal.** The active owner of a community can remove it from the community settings page (`/communities/<id>/settings`, reached from the “Configurações” button on the community details page, which only the owner sees), after confirming in a dialog. The same operation is available as `DELETE /communities/<id>`, which answers `204` on success, `401` without a session, `403` to an active admin or member, `404` when the community does not exist or the caller is not an active member, `410` when the owner repeats the request for a community that is already removed, and `409` on a conflict. Removal is a **soft delete**: `Community.deletedAt` is set and nothing is deleted, so memberships, invitations, join requests and notifications stay as history. A removed community disappears from listings and from every page and API (it answers like one that never existed), and no invitation, join request, membership or settings change can be created, accepted, approved or processed for it; pending invitations and join requests are left untouched but can no longer be used. Every service that writes on behalf of a community takes a row lock on it and checks `deletedAt` (`lockCommunity` in `community-lifecycle.ts`), so a removal and a dependent operation running at the same time can never both succeed. The removal and its `COMMUNITY_DELETED` notification (sent once to each other active member) are saved in one transaction. Restoring a community, deleting data physically and transferring ownership are not part of this feature.

**Community event log.** `CommunityEvent` is an append-only history of what happened in a community: id, community, optional actor (null for system events), event type, entity type and id, a JSON payload and `createdAt`. `recordCommunityEvent(tx, …)` in `community-event.ts` runs inside the caller's transaction, so a rollback of the domain operation also discards its event, and `getCommunityEvents(communityId, { limit, afterId })` returns the history oldest first. There is no update or delete operation, and a database trigger rejects `UPDATE` and `DELETE` on the table even through raw SQL. Event types are free `UPPER_SNAKE_CASE` strings, so new ones need no migration; payload keys that look sensitive (password, token, secret, session, cookie, API key) are rejected. The table has no foreign keys on purpose, so the history outlives the rows it describes. It is not event sourcing: the domain tables stay the source of truth. Existing operations do not write to the log yet.

### Run with Docker Compose

Create a local `.env` file from the provided template, then start the complete stack with one command. `make compose-up` builds the images, starts PostgreSQL, applies pending Prisma migrations automatically, and waits for the application health check before bringing up Nginx:

```sh
cp .env.example .env
```

```sh
make compose-up
```

The application will be available at `https://localhost`. Nginx generates a self-signed certificate for development, so the browser may show a security warning. Stop the services without removing database data with:

```sh
make compose-down
```

### Useful commands

| Command                       | Description                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| `make lint`                   | Run ESLint.                                                                                          |
| `make check`                  | Run Svelte and TypeScript checks.                                                                    |
| `make format-check`           | Check formatting with Prettier.                                                                      |
| `make test`                   | Run unit and component tests with `vitest.unit.config.ts`.                                           |
| `make test-watch`             | Run unit and component tests in Vitest watch mode.                                                   |
| `make test-integration`       | Run integration tests with `vitest.integration.config.ts` against a temporary PostgreSQL database.   |
| `make test-e2e`               | Run browser end-to-end tests against a temporary PostgreSQL database (requires Docker and Chromium). |
| `make test-all`               | Run unit, integration, and end-to-end tests.                                                         |
| `make build`                  | Create the production build.                                                                         |
| `make verify`                 | Run formatting, lint, checks, all tests, and the production build.                                   |
| `make db-migrate name=<name>` | Create and apply a development Prisma migration with the given name.                                 |

Install the Playwright browser once before running end-to-end tests:

```sh
npx playwright install chromium
```

### Design system

The reusable UI library lives in `src/lib/components/ui/`, with design tokens in `src/app.css` and icons in `src/lib/design/icons.ts`. Open `/design` (for example `http://localhost:5173/design`) to see the color palette, typography scale, radii, icons and every component in all variants and states.

Import components with the `#lib` alias:

```svelte
<script lang="ts">
  import Button from '#lib/components/ui/Button.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';
</script>

<TextField label="Nome" name="name" required error={form?.errors?.name?.[0]} />
<Button type="submit" variant="accent" block>Avançar</Button>
```

- **Tokens:** typography by role (`text-display`, `text-title`, `text-heading`, `text-subheading`, `text-body`, `text-label`, `text-meta`, `text-micro`), radii (`rounded-card`, `rounded-input`, `rounded-sub`, `rounded-item`), shadows (`shadow-fab`, `shadow-sheet`) and `border-thin` (1.5px), on top of the existing color palette.
- **Components (19):** `Button`, `IconButton`, `TextField`, `TextArea`, `Select`, `SearchInput`, `Card`, `Badge`, `Avatar`, `SegmentedControl`, `FilterChip`, `Toggle`, `ProgressBar`, `Alert`, `Divider`, `EmptyState`, `NavRow`, `Modal` and `Icon`.
- **Conventions:** props are typed and extend the native element attributes, every component accepts an extra `class`, variants are declared with `Record<Variant, string>`, and interactive components have a visible keyboard focus ring. Links in `Button` and `NavRow` are typed as `ResolvedPathname`, so callers must use `resolve()`.
- **Icons (24):** drawn for the project on a 24×24 grid with a 2px stroke. They are decorative by default; pass `label` to expose them as an image to assistive technologies.

## Team Information

| Member (login) | Main areas                     | Responsibilities                                                                                                         |
| -------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| _ailbezer_     | Authentication and communities | Registration and login, sessions, community workflows, notifications, testing and project drafts.                        |
| _jhualves_     | Chat, friendships and profiles | Community chat and WebSocket UI, friendship workflows, profile community lists and community discovery.                  |
| _ratanaka_     | OAuth and design system        | Google sign-in, profile completion, shared UI components, tokens and documentation.                                      |
| _yvieira-_     | Event infrastructure           | Append-only community event history and database constraints; additional responsibilities must be confirmed by the team. |

## Project Management

- **Work organization:** Work is delivered through feature branches and pull requests, with related changes grouped into small commits.
- **Project management tools:** GitHub is used for version control and pull-request review; issue and milestone usage must be confirmed by the team.
- **Communication channels:** To be confirmed by the team.

## Technical Stack

| Area                | Technology                                                    | Usage and rationale                                                                                                  |
| ------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Frontend            | Svelte 5, SvelteKit 3, TypeScript 6, and Vite 8               | Web application and user interface.                                                                                  |
| Backend             | SvelteKit with Node.js 24 LTS (`node:24-alpine` in Docker)    | Server-side routes and authentication services, with the SvelteKit Node adapter.                                     |
| Authentication      | Zod and Argon2                                                | Zod validates the input of the forms and JSON endpoints; Argon2id stores password hashes, with server-side sessions. |
| Database            | PostgreSQL 17 (`postgres:17-alpine` image) and Prisma 7       | Persists users, communities, memberships, invitations, notifications, and the community event log.                   |
| Infrastructure      | Docker Compose and Nginx                                      | Compose applies pending migrations, waits for app health, and serves traffic over HTTPS.                             |
| Real-time chat      | WebSocket (`ws`), shared event types, and PostgreSQL          | Authenticated community rooms, persisted chat history and server-side validation.                                    |
| Testing and quality | Vitest, Testing Library, Playwright, ESLint, and svelte-check | Unit, integration, and browser end-to-end tests, linting, and static and type checks.                                |
| Design system       | Tailwind CSS 4 theme tokens and Svelte 5 components           | Shared palette, typography, radii, icons and 19 accessible UI components keep screens consistent.                    |

## Application Architecture

```mermaid
flowchart LR
    browser[User browser]

    subgraph compose[Docker Compose]
        nginx[Nginx HTTPS reverse proxy]
        subgraph app[SvelteKit Node.js application]
            routes[Pages and server routes]
            hooks[Session hook]
            schemas[Zod validation schemas]
            auth[Authentication and session service]
            profile[Protected profile page]
            community[Community creation and membership service]
            communityListing[Community discovery and details service]
            joinRequest[Community join-request and admin decision service]
            invitation[Community invitation service]
            leave[Community leave service]
            communitySettings[Community settings service]
            communityDeletion[Community removal and lock service]
            notification[Notification service and inbox]
            friendship[Friendship requests and history]
            chat[Community chat and WebSocket server]
            project[Community project draft service]
            argon[Argon2id password hashing]
            prisma[Prisma client and PostgreSQL adapter]
        end
        dbmigrate[Automatic Prisma migration job]
        postgres[(PostgreSQL 17)]
    end

    browser -->|HTTPS in Compose| nginx
    nginx -->|HTTP on internal network| routes
    routes --> schemas
    schemas --> auth
    routes --> profile
    routes --> community
    routes --> communityListing
    routes --> joinRequest
    routes --> invitation
    routes --> leave
    routes --> communitySettings
    routes --> communityDeletion
    routes --> notification
    routes --> friendship
    routes --> chat
    routes --> project
    community --> schemas
    community --> prisma
    communityListing --> prisma
    joinRequest --> prisma
    invitation --> prisma
    leave --> prisma
    communitySettings --> prisma
    communityDeletion --> prisma
    communityDeletion --> notification
    joinRequest --> notification
    invitation --> notification
    leave --> notification
    communitySettings --> notification
    friendship --> notification
    friendship --> prisma
    chat --> prisma
    chat -->|Broadcast and persist events| browser
    project --> prisma
    notification --> prisma
    hooks -->|Read and validate session cookie| auth
    auth --> argon
    auth --> prisma
    routes -->|Health check| prisma
    prisma --> postgres
    dbmigrate -->|Apply Prisma migrations before app startup| postgres
    auth -->|Set or clear session cookie| browser
```

### Input validation

The server decides: every form action and endpoint validates on its own, whether or not the page sent the HTML attributes. The browser limits are only feedback and are the same as the server ones. Messages are in Portuguese; most forms show them under the field, and sign in, the vote and the profile buttons show one general message.

| Input                                                                    | Server rule                                                                                                       | Browser                               |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| E-mail                                                                   | valid format, up to 254 characters                                                                                | `type=email`, `maxlength`             |
| Password                                                                 | 8 to 128 characters on sign up, 1 to 128 on sign in                                                               | `minlength` (sign up), `maxlength`    |
| Name of a person                                                         | 1 to 100 characters, trimmed                                                                                      | `required`, `maxlength`               |
| Community                                                                | name 1 to 100, description up to 2000, `visibility` and `joinPolicy` from a fixed list                            | `required`, `maxlength`, selects      |
| Project                                                                  | title 1 to 100, description 1 to 2000                                                                             | `required`, `maxlength`               |
| Task                                                                     | title 1 to 100, description 1 to 1000, stack 1 to 200, capacity 1 to 1000 and percentage 1 to 100 (whole numbers) | `required`, `maxlength`, `min`, `max` |
| Community share                                                          | whole number from 0 to 100                                                                                        | `required`, `min`, `max`              |
| Vote                                                                     | a No needs the objection (`change` or `veto`) and a comment of 1 to 1000 characters                               | radios, `required`, `maxlength`       |
| Chat message                                                             | only kind 1, checked tags, non-empty content up to the chat limit, counted in characters                          | checked again on the server           |
| Ids sent in a form or JSON body (invitation, friend request, task, vote) | 20 to 40 lowercase letters and digits                                                                             | hidden fields                         |

The schemas are in `src/lib/schemas/` and `src/lib/governance/events.ts`; the chat rules are in `src/lib/chat/validate.ts`. Ids that come in the URL are not format-checked: a wrong one ends in "not found" and nothing is written. The limits are tested at the value that passes and one past it.

### Concurrency and real time

**How writes are protected.** Each write runs in a transaction. It locks the community (shared, or exclusive for the removal of the community, settings and leaving) and then, when someone acts as a member, that person's membership: a removal waits for the write to finish, and a write that waited on a removal sees it and is refused. Voting also locks the proposal, and tasks and submission lock the project. Unique indexes and conditional updates keep repeated requests from creating a second record.

| Scenario                                                                                                                                                              | Result                                                        | Tests                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------- |
| Someone is removed while voting, sending a message, approving a request, creating or revoking an invitation, adding a task, creating, editing or submitting a project | the write finishes before the removal; none is saved after it | `tests/integration/concurrency.test.ts`              |
| An admin loses the role while removing a member                                                                                                                       | the removal is refused                                        | `tests/integration/concurrency.test.ts`              |
| Removal while the person is joining the chat                                                                                                                          | the connection leaves the room                                | `src/lib/server/chat/join.test.ts`                   |
| Same e-mail registered twice, two settings saves, double removal, leave and removal together, execution started twice                                                 | one valid final state, one notification or event              | `tests/integration/concurrency.test.ts`              |
| Join requests, invitations, friend requests, notifications, votes, submission, tasks and community removal asked at the same time                                     | no duplicate and no half-done state                           | the integration tests of each service                |
| Two sessions: removal, votes, result, reconnection and deadline                                                                                                       | the other session updates without a reload                    | `tests/e2e/chat.spec.ts`, `tests/e2e/voting.spec.ts` |

**What updates without a reload**

| Feature                                                                | Behavior                                          |
| ---------------------------------------------------------------------- | ------------------------------------------------- |
| Messages, proposals, votes and results                                 | live, and reloaded after a reconnection           |
| Leaving, removal, community removal and logout                         | the chat is cut at once                           |
| Voting deadline                                                        | the open page asks the server at the closing time |
| Notifications, join requests, invitations, friendships and member list | on reload or navigation                           |

**Known limits**

- Chat rooms and the rate limit live in the memory of one server process; a second instance would need a shared broker.
- Events are broadcast after they are saved; who misses one gets it when the history is loaded again.
- A vote cast between the page load and the first chat join is only shown after the next voting event or a reload.
- There is no scheduler: an expired voting is closed when someone loads or votes in that community.
- Changing a member's role and taking part in tasks do not exist yet, so they are not covered.
- The load test ran on one machine only; it does not measure the capacity of a deployment.
- Under load, two early runs delivered the messages many seconds late (see below). It did not happen again in the 38 runs that followed, and the cause is not known.

**Load test**

`make load-test` starts a separate Docker stack on port 8443, with its own database, and removes it at the end. 50 people join one community and write 200 messages in four bursts, 48 of them vote at the same moment, and the community page is loaded 200 times, 50 at a time. It is not part of `make verify`, because the times change from machine to machine.

Results on an Apple M2 (8 CPUs, 4 GB for Docker), with other programs running, in 49 runs (32 of them with temporary timing logs, 12 of those with the CPU kept busy on purpose):

- 48 runs passed every check: no message lost or repeated, the same order for everybody, one vote per person and no page error. One run ended with an error that was not captured.
- Message delivery: in 45 of those runs, 95% of the messages arrived in under 1 second, and in one run with the CPU busy in about 2 seconds. In the other two, 95% took up to 12 and 37 seconds.

The first runs found that messages were lost in bursts: marking the conversation as read waited for the rows held by the messages being saved, until new messages could not get a database connection. Marking as read now skips a held row.

## Repository Structure

```text
.
├── .dockerignore                            # Files excluded from Docker build contexts.
├── .env.example                             # Environment variable template for local Compose use.
├── .gitignore                               # Git-ignored files and generated output.
├── .husky/
│   ├── commit-msg                           # Runs commit message validation.
│   ├── pre-commit                           # Runs checks on staged files.
│   └── pre-push                             # Runs checks before pushing.
├── .npmrc                                   # npm configuration.
├── .prettierignore                          # Files excluded from Prettier.
├── .prettierrc                              # Prettier formatting configuration.
├── README.md                                # Project overview, instructions, requirements, and documentation.
├── Dockerfile                               # Multi-stage Docker build for the SvelteKit application.
├── Makefile                                 # Development, Compose, database, and verification commands.
├── commitlint.config.js                     # Conventional commit message rules.
├── compose.yml                              # App, Nginx, PostgreSQL, automatic migrations, and health-gated startup.
├── compose.test.yml                         # PostgreSQL service configuration for tests.
├── eslint.config.js                         # ESLint configuration.
├── nginx/
│   ├── Dockerfile                           # Nginx image and local self-signed TLS certificate setup.
│   └── nginx.conf                           # HTTPS reverse proxy configuration.
├── package.json                             # Dependencies and npm scripts.
├── package-lock.json                        # Locked npm dependency versions.
├── playwright.config.ts                     # Browser end-to-end test configuration.
├── vitest.unit.config.ts                    # Unit and component test configuration.
├── vitest.integration.config.ts             # PostgreSQL integration test configuration.
├── prisma/
│   ├── migrations/
│   │   ├── 20261012132057_init/
│   │   │   └── migration.sql                # Initial user, session, and OAuth schema migration.
│   │   ├── 20261107194703_community_data_model/
│   │   │   └── migration.sql                # Community and membership schema migration.
│   │   ├── 20261121154937_community_invitations/
│   │   │   └── migration.sql                # Community invitation schema migration.
│   │   ├── 20261128190319_community_membership_left/
│   │   │   └── migration.sql                # Adds LEFT to the membership status enum.
│   │   ├── 20261212162741_add_notifications/
│   │   │   └── migration.sql                # Adds persistent per-user notifications and indexes.
│   │   ├── 20261214124101_add_community_deleted_at/
│   │   │   └── migration.sql                # Adds the nullable Community.deletedAt soft-delete column.
│   │   └── migration_lock.toml              # Prisma migration provider metadata.
│   ├── schema.prisma                        # Database models, enums, relations, and constraints.
│   └── seed.ts                              # Database seed entry point.
├── prisma.config.ts                         # Prisma CLI configuration.
├── server.js                                # Production entry: SvelteKit server plus the chat WebSocket on /ws.
├── scripts/
│   ├── test-e2e.sh                          # Starts and cleans up the end-to-end test environment.
│   └── test-integration.sh                  # Starts and cleans up the integration test database.
├── src/
│   ├── app.css                              # Global Tailwind CSS entry point.
│   ├── app.d.ts                             # SvelteKit application type declarations.
│   ├── app.html                             # HTML document template.
│   ├── hooks.server.ts                      # Validates session cookies for incoming requests.
│   ├── hooks.server.test.ts                 # Tests for the server hook.
│   ├── setupTests.ts                         # Registers jest-dom matchers for Vitest.
│   ├── lib/
│   │   ├── assets/
│   │   │   └── favicon.svg                  # Application favicon.
│   │   ├── components/
│   │   │   ├── ParticipationBadge.svelte    # Displays the viewer's community participation state.
│   │   │   ├── notifications/
│   │   │   │   ├── NotificationBell.svelte   # Shared navigation link with the unread notification count.
│   │   │   │   └── NotificationBell.test.ts  # Notification-bell component tests.
│   │   │   └── community/
│   │   │       ├── CommunityJoinRequests.svelte # Owner/admin controls for pending join requests.
│   │   │       ├── CommunityJoinRequests.test.ts # Tests for displaying and deciding join requests.
│   │   │       └── CommunityMembers.svelte # Active-member list and participant profile links.
│   │   ├── index.ts                         # Shared library entry point.
│   │   ├── schemas/
│   │   │   ├── auth.ts                      # Zod schemas for registration and login.
│   │   │   ├── community.ts                 # Zod schemas for communities and invitations.
│   │   │   ├── id.ts                        # Id format for the ids sent in forms.
│   │   │   ├── profile.ts                   # Zod schemas for the profile forms.
│   │   │   ├── project.ts                   # Zod schema for projects.
│   │   │   ├── project-task.ts              # Zod schemas for tasks and the community share.
│   │   │   └── *.test.ts                    # Schema and limit tests.
│   │   ├── types/
│   │   │   └── community.ts                 # Shared community and participation types.
│   │   └── server/
│   │       ├── auth/
│   │       │   └── .gitkeep                 # Keeps the reserved server auth directory in Git.
│   │       ├── db/
│   │       │   └── .gitkeep                 # Keeps the reserved server database directory in Git.
│   │       ├── db.ts                        # Lazy Prisma client and PostgreSQL adapter setup.
│   │       └── services/
│   │           ├── auth.ts                  # Registration, authentication, and session operations.
│   │           ├── auth.test.ts             # Authentication and session service tests.
│   │           ├── notification.ts           # Create, list, count, and mark notifications as read.
│   │           ├── notification.test.ts      # Notification persistence service tests.
│   │           ├── community.ts             # Community creation and creator membership.
│   │           ├── community.test.ts        # Community creation service tests.
│   │           ├── community-invitation.ts     # Create, inspect, accept, reject, and revoke invitations.
│   │           ├── community-invitation.test.ts # Community invitation service tests.
│   │           ├── community-join-request.ts   # Create, inspect, cancel, list, approve, and reject join requests.
│   │           ├── community-join-request.test.ts # Join-request service tests.
│   │           ├── community-listing.ts        # List public communities and load accessible details.
│   │           ├── community-listing.test.ts   # Community listing and detail service tests.
│   │           ├── community-deletion.ts       # Owner-only soft delete of a community, with notifications.
│   │           ├── community-deletion.test.ts  # Community removal service tests.
│   │           ├── community-lifecycle.ts      # Locks a community row and reports whether it is still active.
│   │           ├── community-lifecycle.test.ts # Community lock helper tests.
│   │           ├── community-leave.ts          # Leave a community while protecting the last owner.
│   │           └── community-leave.test.ts     # Community leave service tests.
│   └── routes/
│       ├── +layout.server.ts                # Provides the current user to the shared layout.
│       ├── +layout.svelte                   # Shared navigation and page layout.
│       ├── +page.svelte                     # Public landing page.
│       ├── page.test.ts                     # Landing page tests.
│       ├── cadastro/
│       │   ├── +page.server.ts              # Registration form action and server validation.
│       │   ├── +page.svelte                 # Registration page.
│       │   └── page.server.test.ts          # Registration action tests.
│       ├── dashboard/
│       │   ├── +server.ts                   # Redirects the old dashboard address to the home page.
│       │   └── server.test.ts               # Dashboard redirect tests.
│       ├── communities/
│       │   ├── [id]/
│       │   │   ├── +page.server.ts         # Loads accessible details and admin-visible pending requests.
│       │   │   ├── +page.svelte             # Community details and join-request management UI.
│       │   │   ├── page.server.test.ts      # Community detail load and access tests.
│       │   │   ├── page.test.ts             # Community detail page tests.
│       │   │   ├── +server.ts              # Community removal API: DELETE (owner only, soft delete).
│       │   │   ├── server.test.ts           # Community removal endpoint tests.
│       │   │   ├── invitations/
│       │   │   │   └── +server.ts          # Invitation creation API for owners and admins.
│       │   │   ├── join-requests/
│       │   │   │   ├── +server.ts          # Lists pending requests for active owners/admins.
│       │   │   │   ├── server.test.ts       # Pending-request listing endpoint tests.
│       │   │   │   └── [requestId]/
│       │   │   │       ├── approve/
│       │   │   │       │   ├── +server.ts   # Approves a pending request.
│       │   │   │       │   └── server.test.ts # Approval endpoint tests.
│       │   │   │       └── reject/
│       │   │   │           ├── +server.ts   # Rejects a pending request.
│       │   │   │           └── server.test.ts # Rejection endpoint tests.
│       │   │   ├── join-request/
│       │   │   │   └── +server.ts          # Join-request API: POST, GET, and DELETE.
│       │   │   └── leave/
│       │   │       └── +server.ts          # Leave-community API: POST.
│       │   ├── +page.server.ts             # Loads public communities and viewer participation.
│       │   ├── +page.svelte                 # Public community discovery page.
│       │   ├── page.test.ts                  # Community discovery page tests.
│       │   ├── invitations/[invitationId]/
│       │   │   ├── accept/+server.ts       # Invitation acceptance API.
│       │   │   ├── reject/+server.ts       # Invitation rejection API.
│       │   │   └── revoke/+server.ts       # Invitation revocation API.
│       │   └── new/
│       │       ├── +page.server.ts          # Authenticated community creation action.
│       │       ├── +page.svelte             # Community creation form.
│       │       └── page.server.test.ts      # Community creation action tests.
│       ├── health/
│       │   └── +server.ts                   # Database health-check endpoint.
│       ├── login/
│       │   ├── +page.server.ts              # Login action and session-cookie creation.
│       │   ├── +page.svelte                 # Login page.
│       │   └── page.server.test.ts          # Login action tests.
│       ├── perfil/
│       │   ├── [id]/
│       │   │   ├── +page.server.ts          # Authenticated participant-profile data.
│       │   │   ├── +page.svelte             # Participant-profile page.
│       │   │   └── page.server.test.ts      # Participant-profile route tests.
│       │   ├── +page.server.ts              # Protected profile route data.
│       │   ├── +page.svelte                 # Protected profile page.
│       │   └── page.server.test.ts          # Protected profile route tests.
│       ├── notificacoes/
│       │   ├── +page.server.ts              # Loads the current user's notifications and destinations.
│       │   ├── +page.svelte                 # Notification inbox and read/unread actions.
│       │   ├── [id]/read/+server.ts         # Marks one owned notification as read.
│       │   └── read-all/+server.ts          # Marks all of the current user's notifications as read.
│       └── logout/
│           ├── +server.ts                   # Revokes the session and clears its cookie.
│           └── server.test.ts               # Logout endpoint tests.
├── static/
│   └── robots.txt                           # Search engine crawler instructions.
├── tests/
│   ├── e2e/
│   │   ├── auth.spec.ts                     # Browser end-to-end authentication tests.
│   │   ├── notifications.spec.ts            # Browser tests for the notification inbox and read actions.
│   │   ├── community-invitation.spec.ts    # Browser end-to-end community invitation tests.
│   │   ├── community-join-request.spec.ts   # Browser end-to-end join-request tests.
│   │   ├── community-join-requests-admin.spec.ts # Browser tests for owner/admin request decisions.
│   │   ├── community-leave.spec.ts          # Browser end-to-end leave-community tests.
│   │   ├── community-deletion.spec.ts       # Browser end-to-end community removal tests.
│   │   └── helpers/                         # Shared Playwright test helpers.
│   └── integration/
│       ├── auth.test.ts                     # Registration and login integration tests.
│       ├── notification.test.ts              # Notification persistence integration tests.
│       ├── community.test.ts                # Community model and creation integration tests.
│       ├── community-invitation.test.ts     # Community invitation database integration tests.
│       ├── community-join-request.test.ts   # Join-request database integration tests.
│       ├── community-join-requests-admin.test.ts # Admin request decision integration tests.
│       ├── community-leave.test.ts          # Community leave database integration tests.
│       ├── community-deletion.test.ts       # Community removal authorization, history, and blocking tests.
│       ├── concurrency.test.ts      # Simultaneous actions and removal of whoever acts.
│       ├── community-deletion-concurrency.test.ts # Removal versus concurrent operations tests.
│       ├── health.test.ts                   # Health endpoint integration tests.
│       ├── session.test.ts                  # Persistent session integration tests.
│       └── user.test.ts                     # User data integration tests.
├── tsconfig.json                            # TypeScript configuration.
└── vite.config.ts                           # Vite, SvelteKit, and test configuration.
```

## Database Schema

The Prisma schema defines the models used by authentication, communities, and notifications.

- **User:** `id`, unique normalized `email`, Argon2id `passwordHash`, optional `name` and `avatarUrl`, and `createdAt`.
- **Session:** hashed token `id`, `userId`, and `expiresAt`; sessions last seven days and are deleted when their user is deleted.
- **OAuthAccount:** `id`, `provider`, `providerUserId`, and `userId`; provider identity pairs are unique, and accounts belong to a user. Google sign-in uses the OAuth 2.0 authorization-code flow with PKCE and state verification.
- **Community:** `id`, `name`, optional `description`, `visibility` (`PUBLIC` or `PRIVATE`), and `joinPolicy` (`OPEN` or `APPROVAL`), with creation and update timestamps.
- **CommunityMembership:** links a user to a community with a `role` (`OWNER`, `ADMIN`, or `MEMBER`), a `status` (`PENDING`, `ACTIVE`, `REJECTED`, `REMOVED`, or `LEFT`), and an optional `joinedAt` timestamp. A user can have only one membership record per community. Deleting a community deletes its memberships; a user with memberships cannot be deleted.
- **CommunityInvitation:** links an inviting owner or admin to a target user and community, with a `status` (`PENDING`, `ACCEPTED`, `REJECTED`, or `REVOKED`) and an expiration timestamp. Pending invitations expire after seven days.
- **Notification:** stores a user's notification `type`, `title`, `message`, optional resource reference, `eventKey`, creation time, and optional `readAt`. A unique `(userId, eventKey)` constraint makes event delivery idempotent; indexes support chronological inbox reads and unread counts. Notifications are deleted with their user.
- **CommunityEvent:** stores append-only community history with `communityId`, optional `actorId`, `type`, `entityType`, `entityId`, JSON `payload`, and `createdAt`. Database triggers reject updates and deletes.
- **Event:** stores the Nostr-like chat stream and friendship history. Each row has an arrival sequence, optional `communityId`, author, kind, tags, content, and creation time. Community and friendship events use database rows as persistent history.
- **Friendship:** stores the current state of an unordered pair of users. The pair is canonicalized by sorting user IDs, `requesterId` identifies the sender, and `status` is `PENDING` or `ACCEPTED`.
- **Project:** stores a community project with `communityId`, author, title, description, `status`, the community share and timestamps. Only the author can edit it, and only while it is a `DRAFT`.
- **ProjectTask:** a part of the work of a project, with its stack, capacity and percentage of the future profit.
- **Proposal:** the current state of a voting, with a copy of the rules in force when it opened; the history is in `Event`.
- **ProposalVoter** and **Vote:** who may vote, frozen when the voting opens, and the one vote of each of them.

### Data model reference

Fields, types and constraints of every table, taken from `prisma/schema.prisma`. `PK` is the primary key, `FK` a foreign key, `?` a nullable column. Unless stated, ids are `cuid` strings and `createdAt` defaults to the insertion time.

```mermaid
erDiagram
    User ||--o{ Session : has
    User ||--o{ OAuthAccount : links
    User ||--o{ CommunityMembership : joins
    Community ||--o{ CommunityMembership : has
    Community ||--o{ CommunityInvitation : issues
    User ||--o{ CommunityInvitation : "sends (invitedBy)"
    User ||--o{ CommunityInvitation : "receives (invitedUser)"
    User ||--o{ Notification : receives
    User ||--o{ Event : writes
    Community |o--o{ Event : "groups (optional)"
    Community ||--o{ Project : has
    User ||--o{ Project : writes
    User ||--o{ Friendship : "is user A, user B or requester"
    Project ||--o{ ProjectTask : "is split into"
    Project |o--o| Proposal : "is voted in"
    Community ||--o{ Proposal : holds
    Event ||--o| Proposal : "announces (eventId)"
    Event |o--o| Proposal : "closes (resultEventId)"
    Proposal ||--o{ ProposalVoter : "freezes the voters"
    User ||--o{ ProposalVoter : "may vote"
    ProposalVoter ||--o| Vote : casts
    Event ||--o| Vote : records
```

`CommunityEvent` is not drawn: it stores the community id and the actor id as plain strings, with no foreign keys, so the history survives even if the rows it refers to are changed.

| Table                 | Columns                                                                                                                                                                                                                                                                   | Keys, constraints and indexes                                                                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `User`                | `id` PK, `email` text, `passwordHash` text?, `name` text?, `avatarUrl` text?, `emailNotifications` boolean (default true), `createdAt`                                                                                                                                    | `email` unique                                                                                                                                                                                                                             |
| `Session`             | `id` PK (hash of the token), `userId` FK, `expiresAt` timestamp                                                                                                                                                                                                           | FK to `User` with `CASCADE`; index on `userId`                                                                                                                                                                                             |
| `OAuthAccount`        | `id` PK, `provider` text, `providerUserId` text, `userId` FK                                                                                                                                                                                                              | Unique `(provider, providerUserId)`; FK to `User` with `CASCADE`; index on `userId`                                                                                                                                                        |
| `Community`           | `id` PK, `name` text, `description` text?, `visibility` enum (`PUBLIC`, `PRIVATE`; default `PUBLIC`), `joinPolicy` enum (`OPEN`, `APPROVAL`; default `OPEN`), `createdAt`, `updatedAt`, `deletedAt` timestamp?                                                            | `deletedAt` set means soft-deleted                                                                                                                                                                                                         |
| `CommunityMembership` | `id` PK, `userId` FK, `communityId` FK, `role` enum (`OWNER`, `ADMIN`, `MEMBER`; default `MEMBER`), `status` enum (`PENDING`, `ACTIVE`, `REJECTED`, `REMOVED`, `LEFT`; default `PENDING`), `joinedAt` timestamp?, `lastReadSeq` int (default 0), `createdAt`, `updatedAt` | Unique `(userId, communityId)`; FK to `User` with `RESTRICT`, to `Community` with `CASCADE`; index `(communityId, status)`                                                                                                                 |
| `CommunityInvitation` | `id` PK, `communityId` FK, `invitedById` FK, `invitedUserId` FK, `status` enum (`PENDING`, `ACCEPTED`, `REJECTED`, `REVOKED`; default `PENDING`), `createdAt`, `expiresAt`, `updatedAt`                                                                                   | FKs to `User` with `RESTRICT`, to `Community` with `CASCADE`; indexes `(communityId, status)`, `(invitedUserId, status)`, `(invitedById)`                                                                                                  |
| `Notification`        | `id` PK, `userId` FK, `type` text, `title` text, `message` text, `resourceType` text?, `resourceId` text?, `eventKey` text, `createdAt`, `readAt` timestamp?                                                                                                              | Unique `(userId, eventKey)` (idempotent delivery); FK to `User` with `CASCADE`; indexes `(userId, createdAt)`, `(userId, readAt, createdAt)`                                                                                               |
| `CommunityEvent`      | `id` PK, `communityId` text, `actorId` text?, `type` text, `entityType` text, `entityId` text, `payload` json (default `{}`), `createdAt`                                                                                                                                 | No foreign keys; index `(communityId, createdAt, id)`; trigger `CommunityEvent_append_only` rejects updates and deletes                                                                                                                    |
| `Event`               | `id` PK, `seq` int (unique, auto-increment, defines the order), `communityId` FK?, `authorId` FK, `kind` int, `tags` json, `content` text, `createdAt`                                                                                                                    | FKs with `RESTRICT`; index `(communityId, seq)`                                                                                                                                                                                            |
| `Friendship`          | `id` PK, `userAId` FK, `userBId` FK, `requesterId` FK, `status` enum (`PENDING`, `ACCEPTED`; default `PENDING`), `createdAt`, `acceptedAt` timestamp?                                                                                                                     | Unique `(userAId, userBId)`; `CHECK` `userAId < userBId` (the pair is stored once, in order); FKs to `User` with `CASCADE`; index `(userBId, status)`                                                                                      |
| `Project`             | `id` PK, `communityId` FK, `authorId` FK, `title` text, `description` text, `status` enum (`DRAFT`, `VOTING`, `APPROVED`, `REJECTED`, `EXPIRED`, `EXECUTION`; default `DRAFT`), `communityShare` int (default 0), `createdAt`, `updatedAt`                                | FK to `Community` with `CASCADE`, to `User` with `RESTRICT`; `CHECK` `communityShare` from 0 to 100; indexes `(communityId, createdAt)`, `(authorId, status)`                                                                              |
| `ProjectTask`         | `id` PK, `projectId` FK, `title` text, `description` text, `stack` text, `capacity` int, `percent` int, `createdAt`, `updatedAt`                                                                                                                                          | FK to `Project` with `CASCADE`; `CHECK` `capacity` of at least 1 and `percent` from 1 to 100; index `(projectId, createdAt)`                                                                                                               |
| `Proposal`            | `id` PK, `communityId` FK, `type` enum (`PROJECT`, `RULES`), `projectId` FK?, `eventId` FK, `resultEventId` FK?, `rules` json, `status` enum (`OPEN`, `APPROVED`, `REJECTED`, `EXPIRED`; default `OPEN`), `createdAt`, `closesAt` timestamp, `closedAt` timestamp?        | `projectId`, `eventId` and `resultEventId` unique; FKs to `Community`, `Project` and `Event` with `RESTRICT`; index `(communityId, status, closesAt)`                                                                                      |
| `ProposalVoter`       | `proposalId` FK, `userId` FK                                                                                                                                                                                                                                              | PK `(proposalId, userId)`; FKs to `Proposal` and `User` with `RESTRICT`; index on `userId`                                                                                                                                                 |
| `Vote`                | `id` PK, `proposalId`, `userId`, `choice` enum (`YES`, `NO`), `objection` enum? (`CHANGE`, `VETO`), `comment` text?, `eventId` FK, `createdAt`                                                                                                                            | Unique `(proposalId, userId)` and `eventId`; FK `(proposalId, userId)` to `ProposalVoter` and `eventId` to `Event`, with `RESTRICT`; `CHECK` a Yes has no objection or comment and a No has both; trigger `Vote_immutable` rejects updates |

Relationship cardinalities: a user has many sessions, linked accounts, memberships, notifications, events and projects, and is on the voter list of many proposals; a community has many memberships, invitations, events, projects and proposals; a project has many tasks and at most one proposal; a proposal has many voters and each of them casts at most one vote; a membership belongs to exactly one user and one community (and each pair appears once); an event belongs to one author and, optionally, to one community; a friendship links two different users and records who asked.

- **Community creation:** Authenticated users can create a community with a name (up to 100 characters), optional description (up to 2000 characters), visibility (`PUBLIC` or `PRIVATE`), and join policy (`OPEN` or `APPROVAL`). The creator is added as an `OWNER` with `ACTIVE` status as part of the same database operation. The form is available at `/communities/new`.
- **Community discovery and details:** `/communities` lists public communities with active-member counts and the viewer's participation state. `/communities/<id>` shows community details, owner, visibility, join policy, and member count. Private-community details are returned only to active members or users with a valid pending invitation.
- **Community join requests:** Authenticated users can request membership in an `APPROVAL` community through `POST /communities/<id>/join-request`. `GET` returns the user's own membership status, and `DELETE` cancels a pending request. Active owners and admins can list pending requests with `GET /communities/<id>/join-requests`, then approve or reject one with `POST /communities/<id>/join-requests/<requestId>/approve` or `/reject`. Approval activates the membership and records `joinedAt`; rejection records `REJECTED`. Open communities, active members, pending requests, and rejected or removed memberships are handled according to the service rules.
- **Community invitations:** Owners and admins create invitations through `POST /communities/<id>/invitations`. The invited user retrieves its invitation and can accept or reject it through `POST /communities/invitations/<invitationId>/accept` or `/reject`. Owners and admins can revoke pending invitations through `POST /communities/invitations/<invitationId>/revoke`. Accepting creates or restores an active `MEMBER` membership in a transaction.
- **Leaving a community:** Active members and admins can leave through `POST /communities/<id>/leave`; the membership is preserved with status `LEFT`. An owner may leave only when another active owner remains, preventing a community from losing all ownership.
- **Community members and joined date:** Active memberships include `joinedAt`. The community service lists active members for public communities and restricts private-community member lists to active members. The `CommunityMembers` component displays the role and join date and links to participant profiles.
- **Participant profiles:** `/perfil/[id]` requires authentication and displays the selected user's public profile fields: name and avatar. It returns 404 when the user does not exist.
- **Notifications:** `/notificacoes` lists the authenticated user's latest notifications, shows unread state, and supports marking one or all as read. The shared navigation shows the unread count. Notifications are created in the same database transaction as relevant community events: invitations sent, accepted, rejected, or revoked; join requests received, approved, or rejected; member departures; and community settings changes. Event keys prevent duplicates, and resource references link notifications to accessible communities or invitations.
- **Friendships:** Participant profiles expose `Adicionar amigo`, `Cancelar pedido`, `Aceitar`, `Recusar` and `Remover amigo` according to the relationship state. Requests, acceptance and removal are enforced with the pair and current-state constraints in the database. Friendship actions are persisted as kind `4200` events and friend updates create notifications.
- **Community chat:** Active members enter a community workspace that looks like a chat application. The Svelte client connects to `/ws`, joins an active community room and receives history plus live events. The production entry attaches the WebSocket server to the SvelteKit HTTP server. Server-side rules require membership, validate event structure and allowed kinds, reject oversized or malformed messages and apply rate limits.
- **Project drafts:** Active community members can create project drafts at `/communities/<id>/projects/new`. The draft stores a title, description and author, and remains editable only by the author while its status is `DRAFT`. The edit route prevents editing by other users and rejects projects that are no longer drafts.
- **Voting result rules:** `tally()` in `src/lib/voting/result.ts` is a pure function with no database, network or clock access. It receives the eligible members, the Yes and No votes, the rules that applied when the voting opened (`quorumPercent`, 1 to 100, and `approvalPercent`, 0 to 99; never the community's current rules) and whether the deadline passed, and answers `OPEN`, `APPROVED`, `REJECTED` or `EXPIRED`. The voting closes as soon as the missing votes cannot change the result, or at the deadline. Quorum alone neither closes nor approves it, a tie rejects (Yes must be strictly more than `approvalPercent` of the votes cast) and a deadline without quorum expires the proposal. All comparisons use integers, so there is no rounding.
- **Project lifecycle:** A project moves `DRAFT → VOTING → APPROVED, REJECTED or EXPIRED` (the voting ended without quorum), and an approved project can move to `EXECUTION`; the allowed transitions live in `src/lib/projects/lifecycle.ts` (`COMPLETED` and `CANCELLED` are reserved for the end of the execution and are not used yet). The author submits a draft from the edit page (`POST /communities/<id>/projects/<projectId>/submit`). `submitProject()` runs in one transaction: it locks the community, checks that the caller is the author and still an active member, validates the project (`getSubmissionProblems()`), moves it with an `UPDATE` conditioned on the current status (so concurrent submissions produce exactly one transition) and opens the voting. Owners and admins cannot submit someone else's project. After the submission the project is no longer editable, and a rejected or expired project cannot be submitted again. A draft can only be edited by its author while they are still an active member. `startProjectExecution()` is an explicit author-only step from `APPROVED`: neither the approval nor an owner or admin starts the execution. `applyProjectResult()` is the system call, made inside the transaction that closes a voting, that records the result. Every transition appends a `PROJECT_*` record to the community event history in the same transaction.
- **Opening a voting:** `openProposal()` (`src/lib/server/services/proposal.ts`) does not know about projects: it receives what is being voted on (a project today, rule changes later) and the rules in force. In the caller's transaction it writes the `Event` of kind 4110 (a complete copy of the proposal, signed by who proposed, validated with zod), the `Proposal` row (current state, deadline and a copy of the rules, which never change for a voting that is already open) and one `ProposalVoter` per member allowed to vote. The list of voters is frozen: members who join later do not vote and members who leave stay in it. `whoCanVote` (`ALL_MEMBERS` or `ADMINS`) and `minMemberDays` decide who is on the list (`src/lib/governance/electorate.ts`). If nobody may vote the submission is undone. Until the shared `ruleset.ts` exists (#11), the rules come from `getCurrentRuleset()` in `current-ruleset.ts`, which returns the defaults. Events signed by the system use the user "Arenium", created by a migration without a password and with an e-mail that can never receive mail; it has no profile page. The chat history carries messages (kind 1), proposals (4110, drawn as cards) and results (4112, drawn as notices); votes (4111) are live only and the conversation preview reads only kind 1.
- **Voting:** `castVote()` (`src/lib/server/services/voting.ts`) is the only way to vote, and it runs from a form action, never from the WebSocket (which only accepts kind 1). In one transaction it locks the community (shared) and the `Proposal` row (`FOR UPDATE`), checks that the voting is open and before the deadline, that the person is on the frozen list and is still an active member, writes the event 4111 and the `Vote` row (unique per person, immutable by a database trigger), counts and asks `tally()`. When the votes still missing cannot change the result the voting closes in the same transaction: event 4112 signed by Arenium, `Proposal` updated and the project moved to `APPROVED`, `REJECTED` or `EXPIRED`. A No needs an objection (`change` or `veto`, a veto counts as a No) and a public comment. There is no scheduler: a voting whose deadline passed is closed by `closeDueProposals()` when someone opens the community or votes, and its `closedAt` is the deadline. After the commit the events are broadcast to whoever has the conversation open, and the card on the page reloads its counts.
- **Project tasks:** While a project is a `DRAFT`, its author manages its tasks at `/communities/<id>/projects/<projectId>/tasks` (add, edit and remove through the named form actions `add`, `update` and `remove`). A task has a title, a description, a stack, a maximum number of participants (a whole number from 1 to 1000) and a percentage (a whole number from 1 to 100). The percentage is an abstract share of future profit that belongs to the task, not to its participants, and the author also sets the share of the community (a whole number from 0 to 100, which may be 0, saved through the `share` form action): the percentages of the tasks plus the share of the community must add up to exactly 100%, and the share cannot be below the minimum of the community rules (`minCommunityShare`, read when the project is submitted). `getDistributionProblems()` in `src/lib/projects/tasks.ts` checks all of it. On submission the tasks and the community share are copied into the proposal event. A project may have at most 20 tasks. Every write goes through one guard in `src/lib/server/services/project-task.ts`: the project must belong to the community in the URL, the caller must be its author and still an active member, the community must be alive and the project must still be a `DRAFT`. Owners and admins cannot manage someone else's tasks. The guard locks the project row, and the submission takes the same lock before it reads the tasks, so a task can never change while the project is being submitted and a project in `VOTING` always has the distribution that was validated. Values are validated by the same zod schema in the form action and in the service, the form adds the HTML limits, and the database also refuses a capacity below 1 or a percentage outside 1 to 100, and a community share outside 0 to 100. Participation in tasks, payments and any financial calculation are out of scope.
- **Event history:** Community domain actions can append immutable records to `CommunityEvent` through `recordCommunityEvent()` inside the same database transaction. Updates and deletes are rejected by triggers. Chat and friendship history use the `Event` table and preserve their content independently of the domain rows.
- **Protected profile:** `/perfil` displays the authenticated user's name, email, communities, friends and settings; `/perfil/editar` changes the name.
- **Community creation navigation:** After creation, the server redirects to `/communities/<id>`, where the detail page displays the new community and its membership information.
- **Migrations:** Stored in `prisma/migrations` and applied with `npm run db:deploy`; the Compose startup runs this migration job before starting the application.
- **Development migrations:** Use `make db-migrate name=migration_name` to create and apply a migration against the development database.
- **Health check:** `GET /health` returns HTTP 200 when PostgreSQL is reachable and HTTP 503 otherwise.

## Features List

| Feature                     | Description                                                                                         | Team member(s) | Status      |
| --------------------------- | --------------------------------------------------------------------------------------------------- | -------------- | ----------- |
| User registration           | Validates input and stores unique accounts with Argon2id password hashes.                           | ailbezer       | Implemented |
| Login, sessions, and logout | Authenticates users, persists seven-day sessions, and supports logout.                              | ailbezer       | Implemented |
| Google sign-in              | Authenticates users through Google OAuth 2.0 with authorization code, PKCE, and state.              | ratanaka       | Implemented |
| Signed-in home page         | Lists the user's communities with unread message counts.                                            | ailbezer       | Implemented |
| Protected profile           | Displays authenticated account information and profile controls.                                    | ratanaka       | Implemented |
| Community creation          | Authenticated users create communities; the creator becomes an active owner.                        | ailbezer       | Implemented |
| Community discovery         | Lists public communities with member counts and viewer participation badges.                        | jhualves       | Implemented |
| Community details           | Shows accessible community metadata and participation state; private details are access-checked.    | ailbezer       | Implemented |
| Community join requests     | Users can create, inspect, and cancel pending requests for approval communities.                    | ailbezer       | Implemented |
| Join-request administration | Active owners/admins can list, approve, and reject pending requests.                                | ailbezer       | Implemented |
| Community invitations       | Owners and admins invite users; recipients accept or reject and admins revoke.                      | ailbezer       | Implemented |
| Leaving a community         | Active members can leave; ownership changes are protected by the last-owner rule.                   | ailbezer       | Implemented |
| Community member listing    | Lists active members, exposes join dates and roles, and applies private-community access rules.     | ailbezer       | Implemented |
| Participant profile         | Provides an authenticated profile page at `/perfil/[id]` for a member by user ID.                   | ailbezer       | Implemented |
| Community notifications     | Stores community event alerts; provides an inbox, unread count, and read controls.                  | ailbezer       | Implemented |
| Friendships                 | Sends, accepts, rejects, cancels and removes friendships between authenticated users.               | jhualves       | Implemented |
| Community chat              | Provides persistent real-time chat for active community members over `/ws`.                         | jhualves       | Implemented |
| Project drafts              | Allows active members to create and edit draft projects within a community.                         | ailbezer       | Implemented |
| Append-only event history   | Records immutable community actions and preserves chat/friendship events with database constraints. | yvieira-       | Implemented |
| Database health check       | Reports whether the application can reach PostgreSQL.                                               | ailbezer       | Implemented |

## Modules

| Module                            | Category          | Points    | Rationale and implementation                                                                                                                                                                                                       | Team member(s)     |
| --------------------------------- | ----------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Full-stack framework (SvelteKit)  | Web               | 2 (Major) | SvelteKit uses server-side routes and loads for the backend and Svelte pages for the frontend. The Node adapter provides the production application and server lifecycle.                                                          | ailbezer           |
| Real-time features (WebSockets)   | Web               | 2 (Major) | The `/ws` server attaches to the SvelteKit Node server, validates active membership and event structure, persists chat history, applies rate limits, broadcasts efficiently to room members, and handles join/disconnect behavior. | jhualves           |
| User interaction                  | Web               | 2 (Major) | The application provides participant profiles, persistent community chat, and a friendship system with send, accept, reject, cancel and remove actions plus a friends list.                                                        | ailbezer, jhualves |
| Organization system               | User Management   | 2 (Major) | Communities provide create, read, update and soft-delete operations, member additions/removals, public/private visibility, owner/admin/member roles and community-specific actions.                                                | ailbezer           |
| Object-relational mapper (Prisma) | Web               | 1 (Minor) | Prisma 7 defines the PostgreSQL schema, relations, constraints and migrations, and is used for transactional application data access.                                                                                              | ailbezer           |
| Remote authentication (OAuth 2.0) | User Management   | 1 (Minor) | Google sign-in uses OAuth 2.0 authorization code with PKCE and state validation. Verified identities are linked by provider and external subject, and new users complete their profile.                                            | ratanaka           |
| Complete notification system      | Web               | 1 (Minor) | Persistent notifications cover community invitations, join requests, departures, settings changes and friendship requests/acceptance. Event keys prevent duplicate delivery and the inbox supports unread/read actions.            | ailbezer           |
| Server-Side Rendering (SSR)       | Web               | 1 (Minor) | SvelteKit server loads and server actions render protected and public pages through the Node adapter. This provides server-rendered application content instead of a client-only shell.                                            | ailbezer, ratanaka |
| Custom-made design system         | Web               | 1 (Minor) | Tailwind CSS 4 tokens, 24 custom icons and 19 typed reusable Svelte components provide a consistent palette, typography, radii and accessible states; the `/design` route documents the system.                                    | ratanaka           |
| Append-only community event log   | Modules of choice | 1 (Minor) | This custom module adds transactional, append-only community audit history with sensitive-payload validation and database triggers that reject updates/deletes. It adds traceability and protects historical domain actions.       | yvieira-           |

**Implemented module points:** 14 (subject to project evaluation). Breakdown: 4 major modules × 2 points = 8 points; 6 minor modules × 1 point = 6 points. Each claimed module must be demonstrated during evaluation.

## Individual Contributions

Describe each person's work, linking contributions to features, modules, or components and noting challenges and solutions.

| Member (login) | Specific contributions                                                                                                                                                                                                                                           | Challenges and solutions                                                                                                                                                                                                                                                                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| _ailbezer_     | Authentication and sessions; communities and memberships; notifications and community lifecycle; integration and E2E tests; project draft creation and editing.                                                                                                  | Coordinating authorization checks across server actions and database transactions; preserving soft-deleted community history; and making integration/E2E setup isolated and repeatable.                                                                                                                                                                                                    |
| _jhualves_     | Community discovery and chat UI; WebSocket chat server and event validation; friendship requests and acceptance/removal; profile community lists.                                                                                                                | Keeping client/server event types aligned, validating active membership for each room and resolving reconnect/rate-limit behavior.                                                                                                                                                                                                                                                         |
| _ratanaka_     | Profile page; complete-profile step after login (`/completar-perfil`); Google sign-in with OAuth 2.0 (state, PKCE, account linking); custom design system (tokens, icons, 19 components and the `/design` showcase); dependency audit fix; pull request reviews. | OAuth security: protected the flow with `state` and PKCE, kept the client secret server-side and allowed the external redirect only to Google. Keeping the e2e suite independent of real credentials: the Playwright server uses fake Google credentials and the tests stop at the redirect. Making generic components pass the `resolve()` lint rule: typed `href` as `ResolvedPathname`. |
| _yvieira-_     | Append-only community event-log model, Prisma migration, transactional service, sensitive-payload validation and database update/delete guards.                                                                                                                  | Preserving history without foreign-key cascades, keeping event writes atomic with domain operations, and defending the append-only invariant at the database level.                                                                                                                                                                                                                        |

## Resources

- [Svelte documentation](https://svelte.dev/docs)
- [SvelteKit documentation](https://svelte.dev/docs/kit)
- [SvelteKit Node adapter](https://svelte.dev/docs/kit/adapter-node)
- [TypeScript documentation](https://www.typescriptlang.org/docs/)
- [Node.js v24 documentation](https://nodejs.org/docs/latest-v24.x/api/)
- [PostgreSQL 17 documentation](https://www.postgresql.org/docs/17/)
- [node-postgres documentation](https://node-postgres.com/)
- [Prisma documentation](https://www.prisma.io/docs)
- [Prisma PostgreSQL driver adapter](https://www.prisma.io/docs/orm/overview/databases/postgresql#using-the-node-postgres-driver)
- [Zod documentation](https://zod.dev/)
- [node-argon2 documentation](https://github.com/ranisalt/node-argon2)
- [RFC 9106: Argon2 Memory-Hard Function for Password Hashing and Proof-of-Work Applications](https://www.rfc-editor.org/rfc/rfc9106)
- [Docker Compose documentation](https://docs.docker.com/compose/)
- [Nginx documentation](https://nginx.org/en/docs/)
- [Vite documentation](https://vite.dev/guide/)
- [Tailwind CSS documentation](https://tailwindcss.com/docs)
- [Vitest documentation](https://vitest.dev/)
- [Testing Library documentation](https://testing-library.com/docs/)
- [Playwright documentation](https://playwright.dev/docs/intro)
- [ESLint documentation](https://eslint.org/docs/latest/)
- [Prettier documentation](https://prettier.io/docs/)
- [Google Identity: OAuth 2.0 for web server applications](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Sign in with Google branding guidelines](https://developers.google.com/identity/branding-guidelines)
- [RFC 6749: The OAuth 2.0 Authorization Framework](https://www.rfc-editor.org/rfc/rfc6749)
- [RFC 7636: Proof Key for Code Exchange (PKCE)](https://www.rfc-editor.org/rfc/rfc7636)
- [Tailwind CSS theme variables](https://tailwindcss.com/docs/theme)
- [WAI-ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/)
- [MDN: the dialog element](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog)

### AI Usage

AI was used to reorganize and write this README according to the activity requirements, based on the repository's existing configuration files.

AI assistance was also used to update this README to reflect recently implemented features,
including chat, friendships, project drafts and append-only event history. Final repository
changes are reviewed and verified by the team.

ratanaka used Claude (Anthropic) as a pair-programming assistant for the complete-profile step, Google sign-in (OAuth 2.0) and the design system: setting up the WSL development environment, drafting code and tests, explaining the code, and reviewing pull requests. Every change was reviewed, run and tested locally (unit, integration and end-to-end suites) before being submitted, and the team member can explain each part.

Document any future AI assistance here, including the tasks and project parts involved.

## License

Arenium is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).

You may use, study, modify and redistribute this code, including commercially, as long as any distributed or network-hosted version (for example, a deployed instance of the site) makes its complete source code available to its users under the same license.
