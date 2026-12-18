_This project has been created as part of the 42 curriculum by ailbezer, jhualves, ratanaka and yvieira-_

# Transcendence

## Description

This project is a SvelteKit application with PostgreSQL persistence, user registration and login, server-side sessions, and community membership workflows. The broader product scope and future features are still to be defined by the team.

**Implemented features:** Account registration, email/password and Google sign-in, and logout; protected dashboard and profile; persistent sessions; database health endpoint; community creation with visibility and membership policies; public community discovery and detail pages; join requests for approval-based communities, including owner/admin review and decisions; owner/admin community invitations with acceptance, rejection, and revocation; community leave with owner protection; owner-only community removal (soft delete that keeps the history); active-member listing and profile pages for participants; and a persistent notification system with an inbox, unread counts, and read/unread actions for community invitations, join requests, member departures, and community settings changes.

## Subject Requirements Checklist

Status reflects the current repository and documentation. “Not verified” means the requirement needs runtime or evaluator confirmation; it is not being claimed as complete based on configuration alone.

### Mandatory application requirements

| Requirement                                                                                              | Status                | Assessment                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web application with a frontend, backend, and database                                                   | Implemented           | SvelteKit provides the UI and server routes, with PostgreSQL persistence through Prisma.                                                                                                              |
| Git usage, clear commits, contributions from all team members, and appropriate work distribution         | Partially implemented | The history contains meaningful feature commits and multiple author identities, but the identities do not clearly map to all four README logins; confirm each member’s contributions and attribution. |
| Containerized deployment that runs with one command                                                      | Implemented           | After creating `.env` from `.env.example`, `make compose-up` builds and starts PostgreSQL, applies migrations automatically, waits for the app health check, and starts Nginx.                        |
| Compatibility with the latest stable Google Chrome                                                       | Not verified          | The Chromium E2E suite passed; this does not verify the latest stable Google Chrome.                                                                                                                  |
| No JavaScript warnings or errors in the browser console                                                  | Not verified          | E2E passed, but browser console messages are not asserted in the Playwright suite.                                                                                                                    |
| Accessible Privacy Policy and Terms of Service pages with relevant, non-placeholder content              | Implemented           | Public `/privacidade` and `/termos` pages are linked in the footer, explain data handling and usage rules, and link to each other.                                                                    |
| Multiple users can use the application simultaneously without conflicts                                  | Partially implemented | Integration tests cover concurrent membership, invitations, and owner departures; broader simultaneous-use/load testing is absent.                                                                    |
| Appropriate concurrent behavior, applicable real-time updates, and no data corruption or race conditions | Partially implemented | Integration tests cover concurrent requests, invitations, and owner departures; there is no system-wide load test or live sync.                                                                       |
| Assign the required team roles and have all members contribute to the mandatory part and modules         | Not implemented       | Roles remain undefined, and commit authors cannot confirm required contributions for each README login.                                                                                               |
| Ensure every team member can explain the project and their work                                          | Not verified          | The README does not record whether this has been confirmed with the team.                                                                                                                             |

### Mandatory technical requirements

| Requirement                                                         | Status                | Assessment                                                                                                                                                   |
| ------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clear, responsive, accessible frontend across devices               | Partially implemented | Tailwind styling and labeled forms are present; full-device responsiveness and accessibility have not been verified.                                         |
| Use a CSS framework or styling solution                             | Implemented           | The application uses Tailwind CSS.                                                                                                                           |
| Keep credentials in a Git-ignored `.env` and provide `.env.example` | Implemented           | `.env` is ignored, `.env.example` is tracked, and Compose reads credentials from environment variables.                                                      |
| Clear database schema with well-defined relations                   | Implemented           | The Prisma schema defines users, sessions, OAuth accounts, communities, memberships, and community invitations with relations and constraints.               |
| Secure basic sign-up and login with salted, hashed passwords        | Implemented           | Email/password authentication uses Argon2id password hashes and server-side sessions.                                                                        |
| Validate all forms and user input in both frontend and backend      | Partially implemented | Forms use native HTML constraints and server actions validate with Zod; complete coverage and matching client/server validation have not been verified.      |
| Use HTTPS for connections to the backend                            | Partially implemented | The Compose deployment routes browser traffic through HTTPS in Nginx; local development uses HTTP, so HTTPS is not enforced in every documented environment. |

### Minimum module points

| Requirement                               | Status          | Assessment                                                                                        |
| ----------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------- |
| Complete modules worth at least 14 points | Not implemented | Six points are documented; 8 more are needed to meet the 14-point minimum, subject to evaluation. |

### README requirements

| Requirement                                                                 | Status                | Assessment                                                                                                                                                |
| --------------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| README at repository root with the required italicized first line           | Implemented           | This README is at the repository root and begins with the requested 42 curriculum line.                                                                   |
| Description with project name, goal, and key features                       | Partially implemented | The name and current features are listed, but the project goal and final product scope remain open.                                                       |
| Instructions with prerequisites and step-by-step installation and execution | Implemented           | Setup, development, Compose, migrations, and useful commands are documented.                                                                              |
| Resources section with references and an explanation of AI usage            | Implemented           | Documentation links and the current AI usage statement are included.                                                                                      |
| Team roles and responsibilities for every listed member                     | Not implemented       | The team table still has “To be defined” for roles and responsibilities.                                                                                  |
| Project organization, management tools, and communication channels          | Not implemented       | These details are still “To be defined.”                                                                                                                  |
| Technical stack and rationale for major choices                             | Partially implemented | The technologies and uses are listed, but some choice justifications (including why PostgreSQL was selected) are not documented.                          |
| Database structure, relationships, and key fields/types                     | Partially implemented | Models and relationships are described; field types or a visual schema are not fully documented in the README.                                            |
| Complete implemented-features list, descriptions, and contributors          | Partially implemented | Google OAuth, community discovery, join-request administration, and notifications are documented; confirm attribution with the team.                      |
| Selected modules, points, implementation, justification, and contributors   | Implemented           | Selected modules, rationale, points, and contributors are listed; 6 points do not meet the 14-point minimum, subject to evaluation.                       |
| Detailed individual contributions and challenges for every member           | Partially implemented | Feature and module tables attribute implemented work to ailbezer, but the individual-contributions table and challenge descriptions are still incomplete. |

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

Available pages are `/cadastro` (registration), `/login`, `/dashboard`, `/perfil`, `/communities` (public community discovery), `/communities/<id>` (community details), `/communities/new` (authenticated community creation), and `/notificacoes` (the signed-in user's notification inbox). The dashboard, profile, community creation, and notifications pages require authentication. Community details are available for public communities and for private communities to active members or users with a valid invitation. Active owners and admins can review pending join requests from the community details page. `POST /logout` revokes the current session, `/health` checks the database connection, and community join-request, invitation, leave, and settings workflows generate relevant notifications. Users can mark an individual notification or all notifications as read from the inbox.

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

| Member (login) | Role(s)       | Responsibilities |
| -------------- | ------------- | ---------------- |
| _ailbezer_     | To be defined | To be defined.   |
| _jhualves_     | To be defined | To be defined.   |
| _ratanaka_     | To be defined | To be defined.   |
| _yvieira-_     | To be defined | To be defined.   |

## Project Management

- **Work organization:** To be defined (task distribution, meeting schedule, and tracking process).
- **Project management tools:** To be defined (for example, GitHub Issues or Trello).
- **Communication channels:** To be defined (for example, Discord or Slack).

## Technical Stack

| Area                | Technology                                                    | Usage and rationale                                                                                        |
| ------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Frontend            | Svelte 5, SvelteKit 3, TypeScript 6, and Vite 8               | Web application and user interface.                                                                        |
| Backend             | SvelteKit with Node.js 24 LTS (`node:24-alpine` in Docker)    | Server-side routes and authentication services, with the SvelteKit Node adapter.                           |
| Authentication      | Zod and Argon2                                                | Validate registration and login input; store passwords as Argon2id hashes and manage server-side sessions. |
| Database            | PostgreSQL 17 (`postgres:17-alpine` image) and Prisma 7       | Persists users, communities, memberships, invitations, notifications, and the community event log.         |
| Infrastructure      | Docker Compose and Nginx                                      | Compose applies pending migrations, waits for app health, and serves traffic over HTTPS.                   |
| Testing and quality | Vitest, Testing Library, Playwright, ESLint, and svelte-check | Unit, integration, and browser end-to-end tests, linting, and static and type checks.                      |
| Design system       | Tailwind CSS 4 theme tokens and Svelte 5 components           | Shared palette, typography, radii, icons and 19 accessible UI components keep screens consistent.          |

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
    notification --> prisma
    hooks -->|Read and validate session cookie| auth
    auth --> argon
    auth --> prisma
    routes -->|Health check| prisma
    prisma --> postgres
    dbmigrate -->|Apply Prisma migrations before app startup| postgres
    auth -->|Set or clear session cookie| browser
```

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
│   │   │   ├── auth.test.ts                 # Authentication schema tests.
│   │   │   ├── community.ts                 # Zod schema for community creation.
│   │   │   └── community.test.ts            # Community creation schema tests.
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
│       │   ├── +page.server.ts              # Protects the dashboard route.
│       │   ├── +page.svelte                 # Authenticated dashboard page.
│       │   └── page.server.test.ts          # Dashboard access tests.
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
- **Community creation:** Authenticated users can create a community with a name (up to 100 characters), optional description (up to 2000 characters), visibility (`PUBLIC` or `PRIVATE`), and join policy (`OPEN` or `APPROVAL`). The creator is added as an `OWNER` with `ACTIVE` status as part of the same database operation. The form is available at `/communities/new`.
- **Community discovery and details:** `/communities` lists public communities with active-member counts and the viewer's participation state. `/communities/<id>` shows community details, owner, visibility, join policy, and member count. Private-community details are returned only to active members or users with a valid pending invitation.
- **Community join requests:** Authenticated users can request membership in an `APPROVAL` community through `POST /communities/<id>/join-request`. `GET` returns the user's own membership status, and `DELETE` cancels a pending request. Active owners and admins can list pending requests with `GET /communities/<id>/join-requests`, then approve or reject one with `POST /communities/<id>/join-requests/<requestId>/approve` or `/reject`. Approval activates the membership and records `joinedAt`; rejection records `REJECTED`. Open communities, active members, pending requests, and rejected or removed memberships are handled according to the service rules.
- **Community invitations:** Owners and admins create invitations through `POST /communities/<id>/invitations`. The invited user retrieves its invitation and can accept or reject it through `POST /communities/invitations/<invitationId>/accept` or `/reject`. Owners and admins can revoke pending invitations through `POST /communities/invitations/<invitationId>/revoke`. Accepting creates or restores an active `MEMBER` membership in a transaction.
- **Leaving a community:** Active members and admins can leave through `POST /communities/<id>/leave`; the membership is preserved with status `LEFT`. An owner may leave only when another active owner remains, preventing a community from losing all ownership.
- **Community members and joined date:** Active memberships include `joinedAt`. The community service lists active members for public communities and restricts private-community member lists to active members. The `CommunityMembers` component displays the role and join date and links to participant profiles.
- **Participant profiles:** `/perfil/[id]` requires authentication and displays the selected user's public profile fields: name and avatar. It returns 404 when the user does not exist.
- **Notifications:** `/notificacoes` lists the authenticated user's latest notifications, shows unread state, and supports marking one or all as read. The shared navigation shows the unread count. Notifications are created in the same database transaction as relevant community events: invitations sent, accepted, rejected, or revoked; join requests received, approved, or rejected; member departures; and community settings changes. Event keys prevent duplicates, and resource references link notifications to accessible communities or invitations.
- **Protected profile:** `/perfil` displays the authenticated user's name, email, and profile controls.
- **Community creation navigation:** After creation, the server redirects to `/communities/<id>`, where the detail page displays the new community and its membership information.
- **Migrations:** Stored in `prisma/migrations` and applied with `npm run db:deploy`; the Compose startup runs this migration job before starting the application.
- **Development migrations:** Use `make db-migrate name=migration_name` to create and apply a migration against the development database.
- **Health check:** `GET /health` returns HTTP 200 when PostgreSQL is reachable and HTTP 503 otherwise.

## Features List

| Feature                     | Description                                                                                      | Team member(s) | Status      |
| --------------------------- | ------------------------------------------------------------------------------------------------ | -------------- | ----------- |
| User registration           | Validates input and stores unique accounts with Argon2id password hashes.                        | ailbezer       | Implemented |
| Login, sessions, and logout | Authenticates users, persists seven-day sessions, and supports logout.                           | ailbezer       | Implemented |
| Google sign-in              | Authenticates users through Google OAuth 2.0 with authorization code, PKCE, and state.           | ratanaka       | Implemented |
| Protected dashboard         | Requires an authenticated session to access the dashboard.                                       | ailbezer       | Implemented |
| Protected profile           | Displays authenticated account information and profile controls.                                 | ratanaka       | Implemented |
| Community creation          | Authenticated users create communities; the creator becomes an active owner.                     | ailbezer       | Implemented |
| Community discovery         | Lists public communities with member counts and viewer participation badges.                     | jhualves       | Implemented |
| Community details           | Shows accessible community metadata and participation state; private details are access-checked. | ailbezer       | Implemented |
| Community join requests     | Users can create, inspect, and cancel pending requests for approval communities.                 | ailbezer       | Implemented |
| Join-request administration | Active owners/admins can list, approve, and reject pending requests.                             | ailbezer       | Implemented |
| Community invitations       | Owners and admins invite users; recipients accept or reject and admins revoke.                   | ailbezer       | Implemented |
| Leaving a community         | Active members can leave; ownership changes are protected by the last-owner rule.                | ailbezer       | Implemented |
| Community member listing    | Lists active members, exposes join dates and roles, and applies private-community access rules.  | ailbezer       | Implemented |
| Participant profile         | Provides an authenticated profile page at `/perfil/[id]` for a member by user ID.                | ailbezer       | Implemented |
| Community notifications     | Stores community event alerts; provides an inbox, unread count, and read controls.               | ailbezer       | Implemented |
| Database health check       | Reports whether the application can reach PostgreSQL.                                            | ailbezer       | Implemented |

## Modules

| Module                            | Category        | Points    | Rationale and implementation                                                                                                                                                                                                 | Team member(s) |
| --------------------------------- | --------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Full-stack framework (SvelteKit)  | Web             | 2 (Major) | SvelteKit powers the frontend and backend, including Svelte pages, server-side routes, and the Node.js adapter.                                                                                                              | ailbezer       |
| Object-relational mapper (Prisma) | Web             | 1 (Minor) | Prisma defines the PostgreSQL data model and provides database access and migrations for users and sessions.                                                                                                                 | ailbezer       |
| Remote authentication (OAuth 2.0) | User Management | 1 (Minor) | Google sign-in with the authorization-code flow, PKCE and state verification; accounts are linked by Google's `sub` and only verified emails are accepted. New users complete their profile with the Google name pre-filled. | ratanaka       |
| Custom-made design system         | Web             | 1 (Minor) | Color palette, role-based typography scale, radii and shadows as Tailwind tokens, 24 custom icons and 19 typed, accessible, reusable components, documented on the `/design` page.                                           | ratanaka       |
| Complete notification system      | Web             | 1 (Minor) | “A complete notification system for all creation, update, and deletion actions.” Covers invitations, join requests, departures, and settings changes with persistent alerts and read controls.                               | ailbezer       |

**Implemented module points:** 6 (subject to project evaluation). These modules are documented as implemented features, not as bonus points; the subject considers bonus modules only after the required 14 points have been completed.

## Individual Contributions

Describe each person's work, linking contributions to features, modules, or components and noting challenges and solutions.

| Member (login) | Specific contributions                                                                                                                                                                                                                                           | Challenges and solutions                                                                                                                                                                                                                                                                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| _ailbezer_     | To be defined.                                                                                                                                                                                                                                                   | To be defined.                                                                                                                                                                                                                                                                                                                                                                             |
| _jhualves_     | To be defined.                                                                                                                                                                                                                                                   | To be defined.                                                                                                                                                                                                                                                                                                                                                                             |
| _ratanaka_     | Profile page; complete-profile step after login (`/completar-perfil`); Google sign-in with OAuth 2.0 (state, PKCE, account linking); custom design system (tokens, icons, 19 components and the `/design` showcase); dependency audit fix; pull request reviews. | OAuth security: protected the flow with `state` and PKCE, kept the client secret server-side and allowed the external redirect only to Google. Keeping the e2e suite independent of real credentials: the Playwright server uses fake Google credentials and the tests stop at the redirect. Making generic components pass the `resolve()` lint rule: typed `href` as `ResolvedPathname`. |
| _yvieira-_     | To be defined.                                                                                                                                                                                                                                                   | To be defined.                                                                                                                                                                                                                                                                                                                                                                             |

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

ratanaka used Claude (Anthropic) as a pair-programming assistant for the complete-profile step, Google sign-in (OAuth 2.0) and the design system: setting up the WSL development environment, drafting code and tests, explaining the code, and reviewing pull requests. Every change was reviewed, run and tested locally (unit, integration and end-to-end suites) before being submitted, and the team member can explain each part.

Document any future AI assistance here, including the tasks and project parts involved.

## License

Arenium is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).

You may use, study, modify and redistribute this code, including commercially, as long as any distributed or network-hosted version (for example, a deployed instance of the site) makes its complete source code available to its users under the same license.
