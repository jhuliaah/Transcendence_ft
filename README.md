_This project has been created as part of the 42 curriculum by ailbezer, jhualves, ratanaka and yvieira-_

# Transcendence

## Description

Arenium is an application for communities that want to decide and carry out projects together.

Today these decisions get lost in messaging groups: it is not clear who could vote, which rule
applied or what was decided. In Arenium, each community chooses its own rules, votes on projects
inside the conversation and splits the work into tasks, with everything on record.

Payments are out of the scope of this version: the percentages of a project only describe the
division that was agreed.

It is built with SvelteKit, PostgreSQL for persistent data, server-side sessions for
authentication and a WebSocket endpoint for the community chat.

**Implemented features:** Account registration, email/password and Google sign-in, logout and
protected profiles with editable names and avatars; persistent sessions; public and private communities with open or approval-based
membership; advanced community discovery with text, entry-policy and participation filters,
sorting and pagination; join requests, invitations, member roles, leaves and owner-only soft deletion;
participant profiles, friendships, friend requests and online status; real-time community chat over WebSocket;
voting rules chosen by each community and changed only by voting; projects split into tasks, voted by the
community with quorum and approval thresholds, and carried out by the members who take part in the tasks;
notifications and an unread inbox; an event log that every member can read and download; personal data
export and import; a database health endpoint; and the Docker, Nginx and Prisma deployment stack.

## Subject Requirements Checklist

Status reflects the current repository and documentation.

### Mandatory application requirements

| Requirement                                                                                              | Status      | Assessment                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web application with a frontend, backend, and database                                                   | Implemented | SvelteKit provides the UI and server routes, with PostgreSQL persistence through Prisma.                                                                                                                           |
| Git usage, clear commits, contributions from all team members, and appropriate work distribution         | Implemented | The history contains feature, fix, test, docs and chore commits linked to branches and pull requests. The identity mapping and contribution allocation for all four members are documented below.                  |
| Containerized deployment that runs with one command                                                      | Implemented | After creating `.env` from `.env.example`, `make compose-up` builds and starts PostgreSQL, applies migrations automatically, waits for the app health check, and starts Nginx.                                     |
| Compatibility with the latest stable Google Chrome                                                       | Implemented | Main flows pass in Google Chrome 153 at mobile, tablet and desktop widths (audit on 2026-12-22); `ui-audit.spec.ts` repeats the checks in Chromium on every E2E run.                                               |
| No JavaScript warnings or errors in the browser console                                                  | Implemented | `ui-audit.spec.ts` fails on any console error or warning on every page, signed out and in, at three widths; the Chrome audit found none in dev or production builds.                                               |
| Accessible Privacy Policy and Terms of Service pages with relevant, non-placeholder content              | Implemented | Public `/privacidade` and `/termos` pages are linked in the footer, explain data handling and usage rules, and link to each other.                                                                                 |
| Multiple users can use the application simultaneously without conflicts                                  | Implemented | Simultaneous actions, two-session scenarios and a load test with 50 users are covered (see [Concurrency and real time](#concurrency-and-real-time)); two load runs had long delays, listed there as a known limit. |
| Appropriate concurrent behavior, applicable real-time updates, and no data corruption or race conditions | Implemented | The risky flows are protected by transactions, row locks and constraints, and tested; the limits are listed in [Concurrency and real time](#concurrency-and-real-time).                                            |
| Assign the required team roles and have all members contribute to the mandatory part and modules         | Implemented | The team confirmed role and module ownership; the GitHub, commit and pull-request history supports the documented distribution.                                                                                    |

### Mandatory technical requirements

| Requirement                                                         | Status      | Assessment                                                                                                                                                                     |
| ------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clear, responsive, accessible frontend across devices               | Implemented | Checked with axe-core (WCAG 2.1 AA) and keyboard at 360, 768 and 1280 px: no violations or overflow; see [Frontend audit](#frontend-audit).                                    |
| Use a CSS framework or styling solution                             | Implemented | The application uses Tailwind CSS.                                                                                                                                             |
| Keep credentials in a Git-ignored `.env` and provide `.env.example` | Implemented | `.env` is ignored, `.env.example` is tracked, and Compose reads credentials from environment variables.                                                                        |
| Clear database schema with well-defined relations                   | Implemented | The Prisma schema defines 17 models, from users and sessions to projects, tasks, proposals and votes, with relations and constraints. See [Database Schema](#database-schema). |
| Secure basic sign-up and login with salted, hashed passwords        | Implemented | Email/password authentication uses Argon2id password hashes and server-side sessions.                                                                                          |
| Validate all forms and user input in both frontend and backend      | Implemented | Every form action and endpoint validates on the server; the pages repeat the limits in HTML. See [Input validation](#input-validation).                                        |
| Use HTTPS for connections to the backend                            | Implemented | The deployment serves the application only over HTTPS through Nginx, chat included. See [HTTPS](#https).                                                                       |

### Minimum module points

| Requirement                               | Status      | Assessment                                                                                                                                             |
| ----------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Complete modules worth at least 14 points | Implemented | The README documents 20 points across 14 modules: 6 major modules (12 points) and 8 minor modules (8 points), subject to peer-evaluation confirmation. |

### README requirements

| Requirement                                                                 | Status      | Assessment                                                                                                                                                                                              |
| --------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| README at repository root with the required italicized first line           | Implemented | This README is at the repository root and begins with the requested 42 curriculum line.                                                                                                                 |
| Description with project name, goal, and key features                       | Implemented | The [Description](#description) states the goal, the problem it solves, what is out of scope and the key features.                                                                                      |
| Instructions with prerequisites and step-by-step installation and execution | Implemented | Setup, development, Compose, migrations, and useful commands are documented.                                                                                                                            |
| Resources section with references and an explanation of AI usage            | Implemented | Documentation links and the current AI usage statement are included.                                                                                                                                    |
| Team roles and responsibilities for every listed member                     | Implemented | Each member's primary role and responsibilities are documented below and confirmed by the team.                                                                                                         |
| Project organization, management tools, and communication channels          | Implemented | GitHub Issues, Projects, and Milestones organize the work; Notion recorded initial decisions and WhatsApp was the official team communication channel. The complete workflow is documented below.       |
| Technical stack and rationale for major choices                             | Implemented | The role of each technology and the reason for it are documented in [Technical Stack](#technical-stack), including why PostgreSQL fits.                                                                 |
| Database structure, relationships, and key fields/types                     | Implemented | Every table is described with its columns, types, constraints and relations, with a diagram, in [Database Schema](#database-schema).                                                                    |
| Complete implemented-features list, descriptions, and contributors          | Implemented | The features table lists authentication, profiles, communities, notifications, friendships, chat, projects, voting, search, data transfer and health checks, with team members tied to GitHub evidence. |
| Selected modules, points, implementation, justification, and contributors   | Implemented | The README lists 14 selected modules, their 20-point total, implementation, justification, and team members. Subject evaluation may confirm or reject individual claims.                                |
| Detailed individual contributions and challenges for every member           | Implemented | The individual-contributions table lists work and challenges for ailbezer, jhualves, ratanaka and yvieira-, with identity mapping and GitHub history checked below.                                     |

## Instructions

### Prerequisites

- Node.js v24.21.0 (LTS) and npm v11.19.0.
- Docker Engine and Docker Compose v2 to run the containerized services.
- Git to clone the repository.

### Run in development

1. Clone the repository and open its directory.
2. Install the dependencies and generate the Prisma Client:

   ```sh
   make install
   ```

3. Start the development database, apply migrations, and start the development server:

   ```sh
   make dev
   ```

4. Open the URL printed by Vite in the terminal (usually `http://localhost:5173`).

`make dev` requires Docker and uses the PostgreSQL test database on `localhost:5434`. The database remains running after stopping the development server. The app reads and writes user and session data in this database.

### Run with Docker Compose

Create a local `.env` file from the provided template, then start the complete stack with one command. `make compose-up` builds the images, starts PostgreSQL, applies pending Prisma migrations automatically, and waits for the application health check before bringing up Nginx:

```sh
cp .env.example .env
```

```sh
make compose-up
```

The application will be available at `https://localhost:4443` (set `HTTPS_PORT` to use another port; port 443 needs root on the 42 machines). Nginx uses a self-signed certificate, so the browser shows a security warning (see [HTTPS](#https)). Stop the services without removing database data with:

```sh
make compose-down
```

**Google sign-in (optional).** The rest of the application works without it. To turn it on, create an OAuth client ID in the [Google Cloud console](https://console.cloud.google.com/apis/credentials), register `https://localhost:4443/login/google/callback` as an authorized redirect URI (with the same port as `HTTPS_PORT`) and fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env` before `make compose-up`.

### HTTPS

The project runs in two ways, and only the deployment is meant to be used over a network:

| Environment                    | Address                  | Protocol between browser and backend |
| ------------------------------ | ------------------------ | ------------------------------------ |
| Deployment (`make compose-up`) | `https://localhost:4443` | HTTPS, and `wss` for the chat        |
| Development (`make dev`)       | `http://localhost:5173`  | HTTP, on purpose, on your machine    |

In the deployment the traffic goes this way:

```
browser --HTTPS / wss--> Nginx (only published port) --HTTP / ws--> app:3000 --> PostgreSQL
```

- **Entry point:** Nginx is the only service that publishes a port (`HTTPS_PORT`, 4443 by default).
  The application and the database are reachable only inside the Compose network, where the
  connections are not encrypted.
- **Certificate:** self-signed, `CN=localhost`, RSA 2048, valid for 365 days. It is generated by
  `nginx/Dockerfile` when the image is built, so no key is stored in the repository. No certificate
  authority signed it, which is why the browser asks you to accept it. To create a new one, rebuild
  the image with `docker compose build --no-cache nginx`.
- **TLS versions:** 1.2 and 1.3. TLS 1.0 and 1.1 are refused.
- **Plain HTTP:** port 80 is not published, and an `http://` request sent to the HTTPS port gets a
  `400 Bad Request` from Nginx. There is no redirect.
- **Proxy headers:** Nginx forwards `Host`, `X-Real-IP`, `X-Forwarded-For` and
  `X-Forwarded-Proto: https`, and upgrades the connection for `/ws`. It does not send
  `Strict-Transport-Security`, which would also affect the HTTP development server on `localhost`.
- **Cookies:** the session cookie and the temporary Google sign-in cookies are `HttpOnly`,
  `Secure` in production and `SameSite=Lax`.
- **Origin check:** form submissions and the chat connection from another origin are refused.

### Useful commands

| Command                       | Description                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| `make install`                | Install the dependencies and generate the Prisma Client.                                             |
| `make compose-logs`           | Follow the logs of the Compose services.                                                             |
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

### Frontend audit

The frontend was audited on 2026-12-22 against the subject's mandatory frontend requirements (issue #69), in Google Chrome 153 driven by Playwright, at three widths: 360 × 740 (mobile), 768 × 1024 (tablet) and 1280 × 800 (desktop).

**Pages.** Signed out: `/`, `/login`, `/cadastro`, `/privacidade`, `/termos` and `/design`. Signed in, with seeded communities, friendships, notifications and projects: `/`, `/communities`, `/communities/new`, `/communities/<id>` (chat workspace), `/communities/<id>/settings`, `/communities/<id>/projects/new`, the edit and tasks pages of a draft project, `/notificacoes`, `/perfil`, `/perfil/editar`, `/perfil/dados` and `/perfil/<id>`.

**What was checked on every page and width.**

- Console: no error, warning or uncaught exception, both on the production build (`node server.js`) and on `make dev`, where Svelte also reports development warnings.
- Layout: no horizontal scroll and no element outside the viewport.
- Accessibility: [axe-core](https://github.com/dequelabs/axe-core) with the WCAG 2.0/2.1 A and AA rules and its best practices (contrast, names and labels, landmarks, titles, ARIA use).
- Keyboard: every page was walked with Tab; every stop has a visible focus indicator and an accessible name, and no stop is hidden. Submitting the forms empty leaves focus on the field to fill, and error messages are linked to their fields with `aria-describedby`.

**Problems found and fixed.**

| Problem                                                                                                                             | Where                                                           | Fix                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Text contrast below 4.5:1: the `text-blue-600` back links (4.36:1) and the `text-gold-700` eyebrows (4.48:1) on the page background | Project creation, edit and tasks pages, `/design`               | Use `text-blue-800` (7.85:1) and `text-gold-800` (5.70:1).                               |
| White text on the `success` button at 4.33:1                                                                                        | `Button` (`variant="success"`), e.g. accepting a friend request | New `green-600` token (`#117a57`, 5.32:1) for the button background.                     |
| No `main` landmark, so content sat outside landmarks                                                                                | Project creation, edit and tasks pages                          | The page wrapper is now `<main>`.                                                        |
| `aria-label` on a plain `div` (not allowed without a role)                                                                          | Step bar of the project creation wizard                         | The bar only repeats the "Etapa X de 2" text, so it is hidden from assistive technology. |
| Error pages had no `<title>`, no `main` and no way back                                                                             | Any `error()` response, e.g. a 404 or a 409                     | New `src/routes/+error.svelte` with a Portuguese title, the message, and a link home.    |
| `binding_property_non_reactive` warning in the console                                                                              | `SegmentedControl`                                              | The array that holds the option buttons is now `$state`.                                 |

**Automated check.** `tests/e2e/ui-audit.spec.ts` runs with `make test-e2e` and visits the same pages at the three widths, plus the ones added after the audit: `/communities/<id>/regras`, `/communities/<id>/eventos` and the page of a project in execution. It fails when a page logs a console error or warning, throws, answers an error status, scrolls horizontally, has an empty `<title>` or does not have exactly one `main` landmark. It also checks that an error page keeps the title, the landmark and the link home. Contrast and the remaining axe rules are not part of the suite, to avoid a new dependency; repeat them with the [axe DevTools](https://www.deque.com/axe/devtools/) extension or Lighthouse when a page changes.

**Limits.** The audit covers the pages as they load and the empty-form errors; interactive states such as dialogs, the chat while sending and voting are exercised by the functional E2E specs but were not run through axe one by one. Opening by hand a URL that answers an error (for example the tasks page of a project that is no longer a draft) makes Chrome log the HTTP status of that request; this is the browser reporting the response, not an application error, and no link in the interface leads there.

## Team Information

The subject requirement for team roles is satisfied with the following assignments. Every member is a developer, and each role is based on the team's confirmed responsibilities and the implementation visible in the GitHub history.

| Member (login) | Assigned role              | Key GitHub/project achievements                                                                                                                                                                                                                                                                                                                                                                            |
| -------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _ailbezer_     | Developer; Product Manager | Coordinated and implemented the authentication and community areas, including sessions, profiles and avatars, community creation and administration, notifications, project drafts, advanced search and data export/import. GitHub history shows feature, test and documentation deliveries, plus pull requests for advanced search, presence, data export/import and the Compose deployment.              |
| _jhualves_     | Developer; Product Owner   | Owned the product-facing chat and community experience, implementing the public/community discovery redesign, real-time WebSocket chat, friendships, profile community lists and the chat UI. GitHub history shows the related feature branches and pull requests, including community chat, friendships, chat author linking and the community/profile redesign.                                          |
| _ratanaka_     | Developer                  | Implemented Google OAuth 2.0 with state and PKCE, profile completion, the custom design system and reusable Svelte components. GitHub history shows pull requests for OAuth, the design system and profile completion, and reviews of other team members' work.                                                                                                                                            |
| _yvieira-_     | Developer; Tech Lead       | Leads technical implementation and review across standard user management, profile and avatar behavior, advanced search, append-only community events, database constraints and project/voting infrastructure. GitHub history shows the event-log migration and service, profile avatar and search work, project/voting modules, concurrency fixes and substantial pull-request review and merge activity. |

Each member confirmed the assigned role and responsibilities. The team also confirmed that all four members participated in the mandatory application work and in the selected modules through implementation, supporting code, testing, documentation or pull-request review. No conflicting or unresolved role assignment remains.

## Project Management

- **Planning and tracking:** GitHub Issues and a GitHub Projects Kanban board are used to plan and track implementation work. The team created Milestones for `Fase 0` through `Fase 5`, but tasks were added to and completed within `Fase 0` through `Fase 3`. Notion was used to record the initial decisions and Figma was used to design the greenfield architecture.
- **Task distribution:** Tasks are registered as Issues linked to the GitHub Project. The team separates the work into Milestones and members voluntarily choose the tasks they will implement.
- **Issue, branch, and commit flow:** A new feature or fix starts from an Issue and an associated feature branch. Branch names in the repository use prefixes such as `feat/`, `fix/`, `docs/`, `test/`, and `chore/`; some names include the Issue number. The implementation is split into small, focused commits with Conventional Commit prefixes such as `feat:`, `fix:`, `docs:`, `test:`, and `chore:`.
- **Pull-request review and merge:** When a task is complete, the responsible member opens a pull request to merge the feature branch into `dev`. The other team members review the pull request and merge it when the change is acceptable. The last pull requests before the delivery (from #131 on) went straight to `main`. History is maintained with merge commits that identify the pull request and source branch.
- **Communication:** WhatsApp is the team's official communication channel for coordination and status discussions. GitHub is used for technical communication in Issues and pull-request reviews. Notion also retains the initial project decisions.
- **Development support and quality gates:** The team used Claude Code as an AI coding assistant. Husky checks are installed through `npm`: `pre-commit` runs `lint-staged`, ESLint, Svelte checks, and the production build; `commit-msg` validates commit conventions with commitlint; `pre-push` runs `npm audit` and the complete test suite.
- **Identity mapping and contribution allocation:** The team confirmed the identities below. The GitHub account is the pull-request identity, while the author names and e-mails are the commit identities found in the repository.

| Team member | GitHub identity  | Commit identity or e-mail                                                                                                                                                |
| ----------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| _ailbezer_  | `Ailton-Bezerra` | `Ailton` / `Ailton_bezerra` / `ailtonbsilva96@gmail.com`; `Ailbezer` / `ailbezer@users.noreply.github.com`                                                               |
| _jhualves_  | `jhuliaah`       | `jhulia` / `Jhulia Carvalho` / `jhuliaah@hotmail.com`; `--jhulia` / `--jhuliaah@hotmail.com` (mistyped Git configuration); `115580017+jhuliaah@users.noreply.github.com` |
| _ratanaka_  | `Zephele`        | `Zephele` / `Rafael Tanaka` / `rafaeltanakax@gmail.com`; `116230287+Zephele@users.noreply.github.com`                                                                    |
| _yvieira-_  | `YuriVdSantos`   | `Yuri Santos` / `yurivdsantos@outlook.com`; `65120655+YuriVdSantos@users.noreply.github.com`                                                                             |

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

### Role of each technology and why it fits

Each point below is something the repository actually uses, so the reason can be checked in the code.

| Technology         | Role in Arenium                                                                                                                                                                                                 | What the project relies on                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SvelteKit          | Full-stack framework: pages, server `load` functions, form actions and the endpoints live in the same project.                                                                                                  | One codebase and one set of types for the interface and the server. Forms work as server actions, so the server validates every input even without JavaScript. `adapter-node` produces the production server, which also hosts the WebSocket.                                                                                                                                                                                              |
| TypeScript         | Language of the whole project, client and server.                                                                                                                                                               | Shared types between the chat client and server (`src/lib/chat/types.ts`) and `svelte-check` in the commit hooks catch mismatches before they run.                                                                                                                                                                                                                                                                                         |
| Tailwind CSS 4     | Styling of the pages and of the design system.                                                                                                                                                                  | Theme tokens (palette, type, radii) defined once in `src/app.css`, reused by the 19 components in `src/lib/components/ui/`.                                                                                                                                                                                                                                                                                                                |
| PostgreSQL 17      | The only database: users, profile photos, communities, memberships, invitations, notifications, friendships, chat messages, projects, tasks, task participations, proposals, votes and the community event log. | A relational database with transactions and constraints. The code uses row locks (`SELECT ... FOR UPDATE`, in `community-lifecycle.ts`) so concurrent requests cannot corrupt a community or a vote; triggers that make the event log append-only and votes immutable; `CHECK` constraints; foreign keys; unique and partial indexes, with `pg_trgm` trigram indexes for the community search; enums; and `JSON` columns for event tags.   |
| Prisma 7           | Schema, migrations and data access.                                                                                                                                                                             | `prisma/schema.prisma` is the single description of the tables; versioned migrations in `prisma/migrations/` are applied automatically by Docker Compose; the typed client (with the `pg` adapter) is used inside interactive transactions. Raw SQL is used for the row locks, the community search sorted by members, the unread message counts and the health check, and the migrations use it for the triggers and `CHECK` constraints. |
| WebSocket (`ws`)   | Real-time chat on `/ws`.                                                                                                                                                                                        | Also tells accepted friends who is online. A persistent connection per member, authenticated with the session cookie, an `Origin` check, rooms per community, rate limiting and server-side validation of every event. Messages are saved in PostgreSQL before they are broadcast.                                                                                                                                                         |
| Zod                | Validation of form and endpoint input on the server.                                                                                                                                                            | Schemas in `src/lib/schemas/` check the input again on the server; some pages reuse them in the browser.                                                                                                                                                                                                                                                                                                                                   |
| Sharp              | Checks profile photos on the server.                                                                                                                                                                            | The file signature and the decoded pixels are validated before the image is stored.                                                                                                                                                                                                                                                                                                                                                        |
| Argon2             | Password hashing.                                                                                                                                                                                               | Argon2id hashes, as recommended by RFC 9106.                                                                                                                                                                                                                                                                                                                                                                                               |
| Docker Compose     | One-command deploy: database, migrations, application and Nginx.                                                                                                                                                | `make compose-up` starts everything in order: the application only starts after the migrations succeed and Nginx only after the application is healthy.                                                                                                                                                                                                                                                                                    |
| Nginx              | HTTPS entry point of the deploy.                                                                                                                                                                                | Terminates TLS, passes the WebSocket upgrade and limits the request size to 3 MB and keeps the application off the public network.                                                                                                                                                                                                                                                                                                         |
| Vitest, Playwright | Tests.                                                                                                                                                                                                          | Unit and component tests, integration tests against a throwaway PostgreSQL container, and end-to-end tests in Chromium, all run by the `pre-push` hook.                                                                                                                                                                                                                                                                                    |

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
            project[Project, task and participation services]
            voting[Voting and community rules services]
            eventLog[Community event log and JSON export]
            dataTransfer[Personal data export and import]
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
    routes --> voting
    routes --> eventLog
    routes --> dataTransfer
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
    project --> notification
    project -->|Submit to a vote| voting
    voting -->|Apply the result| project
    voting --> notification
    voting --> prisma
    voting -->|Announce votes and results| chat
    eventLog --> prisma
    dataTransfer --> prisma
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
| Two acceptances for the last place of a task                                                                                                                          | the capacity is never passed                                  | `tests/integration/task-participation.test.ts`       |
| Join requests, invitations, friend requests, notifications, votes, submission, tasks and community removal asked at the same time                                     | no duplicate and no half-done state                           | the integration tests of each service                |
| Two sessions: removal, votes, result, reconnection and deadline                                                                                                       | the other session updates without a reload                    | `tests/e2e/chat.spec.ts`, `tests/e2e/voting.spec.ts` |

**What updates without a reload**

| Feature                                                                | Behavior                                                                     |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Messages, proposals, votes and results                                 | live through `/ws`, and reloaded after reconnection                          |
| Presence snapshot and friend online/offline changes                    | live through `/ws`                                                           |
| Leaving, removal, community removal and logout                         | the chat connection is closed for the affected user                          |
| Voting deadline                                                        | the open page asks the server at the closing time                            |
| Notifications, join requests, invitations, friendships and member list | refreshed every 5 seconds while the tab is visible and when it regains focus |

**Known limits**

- Chat rooms and the rate limit live in the memory of one server process; a second instance would need a shared broker.
- Events are broadcast after they are saved; who misses one gets it when the history is loaded again.
- A vote cast between the page load and the first chat join is only shown after the next voting event or a reload.
- There is no scheduler: an expired voting is closed when someone loads or votes in that community.
- Under load, two early runs delivered the messages many seconds late: 95% of them took up to 12 and 37 seconds. It did not happen again in the runs that followed, and the cause is not known.
- Only the author accepts requests and starts the execution of a project: if the author leaves the community, nobody can do it in their place.
- Project task percentages and concurrent submissions are validated by integration tests, but the load test does not change task assignments or member roles.
- The load test ran on one machine only; it does not measure the capacity of a deployment.
- Historical timing runs are machine-dependent and are not treated as capacity guarantees.

**Load test**

`make load-test` starts the isolated `compose.load.yml` stack on port 8443, uses a separate database and removes the stack at the end. The scenario is implemented in `scripts/load-test.mjs` and is intentionally not part of `make verify`, because timing results vary by machine.

The current scenario:

- creates a configurable number of users, 50 by default, and joins them to a community and presence room;
- sends 200 chat events when 50 users send four messages each, checks delivery once per connection and verifies the same event order;
- tests advanced community search with 200 concurrent requests by default and 50-request concurrency;
- opens a project proposal and starts simultaneous votes, rejects repeated votes and closes the voting with the final two participants;
- creates 100 concurrent profile/notification queries for friendship and notification consistency;
- exercises data export and validated data import across up to 10 concurrent importers;
- loads the community page 200 times, with 50 concurrent requests by default, and records HTTP status and latency;
- verifies friend presence snapshots and live online/offline updates.

The script prints timing distributions for search, friendships, messages, votes, page loads and other tested operations. It has assertions for every scenario.

## Repository Structure

```text
.
├── .dockerignore                            # Files excluded from Docker build contexts.
├── .env.example                             # Environment variable template for local Compose use.
├── .gitignore                               # Git-ignored files and generated output.
├── .gitattributes                           # Repository text and merge attributes.
├── .npmrc                                   # npm configuration.
├── .prettierignore                          # Files excluded from Prettier.
├── .prettierrc                              # Prettier formatting configuration.
├── .husky/                                  # commit-msg, pre-commit, and pre-push quality gates.
├── README.md                                # Project overview, instructions, requirements, and documentation.
├── Dockerfile                               # Multi-stage Docker build for the SvelteKit application.
├── Makefile                                 # Development, Compose, database, and verification commands.
├── commitlint.config.js                     # Conventional commit message rules.
├── eslint.config.js                         # ESLint configuration.
├── LICENSE                                  # Project license.
├── compose.yml                              # Application, Nginx, PostgreSQL, migrations, and startup.
├── compose.test.yml                         # PostgreSQL test environment.
├── compose.load.yml                         # Isolated concurrent load-test environment.
├── nginx/                                   # Dockerfile and HTTPS reverse-proxy configuration.
├── package.json                             # Dependencies and npm scripts.
├── package-lock.json                        # Locked npm dependency versions.
├── playwright.config.ts                     # Browser end-to-end test configuration.
├── vitest.unit.config.ts                    # Unit and component test configuration.
├── vitest.integration.config.ts             # PostgreSQL integration test configuration.
├── prisma/                                  # Database schema and migrations.
│   ├── migrations/*/                        # Timestamped SQL migrations.
│   └── schema.prisma                        # Database models, enums, relations, and constraints.
├── prisma.config.ts                         # Prisma CLI configuration.
├── server.js                                # Production entry with the chat WebSocket.
├── scripts/                                 # Test, setup, and load-test runners.
│   ├── test-e2e.sh                          # Browser test runner.
│   ├── test-integration.sh                  # PostgreSQL integration test runner.
│   ├── load-test.sh                         # Load-test stack runner.
│   └── load-test.mjs                        # Concurrent WebSocket and HTTP scenario.
├── src/                                     # Application source code.
│   ├── app.css                              # Global Tailwind CSS entry point.
│   ├── app.html                             # HTML document template.
│   ├── hooks.server.ts                      # Incoming-request session hook.
│   ├── setupTests.ts                        # Vitest DOM test setup.
│   ├── lib/                                 # Components, services, schemas, and domain logic.
│   └── routes/                              # SvelteKit pages and server endpoints.
├── static/                                  # Public static assets.
│   └── robots.txt                           # Search engine crawler instructions.
├── tests/                                   # Automated test suites.
│   ├── e2e/                                 # Browser scenarios and Playwright helpers.
│   └── integration/                         # PostgreSQL scenarios and database helpers.
├── tsconfig.json                            # TypeScript configuration.
└── vite.config.ts                           # Vite, SvelteKit, and test configuration.
```

## Database Schema

The Prisma schema defines the models used by authentication, communities, chat, notifications, friendships, projects and voting.

- **User:** `id`, unique normalized `email`, Argon2id `passwordHash`, optional `name` and `avatarUrl`, email notification preference, and `createdAt`.
- **UserAvatar:** separated `userId`, MIME type and binary image data; one row belongs to one user and is deleted with the user. A missing row means the UI renders the name initial as the default avatar.
- **Session:** hashed token `id`, `userId`, and `expiresAt`; sessions last seven days and are deleted when their user is deleted.
- **OAuthAccount:** `id`, `provider`, `providerUserId`, and `userId`; provider identity pairs are unique, and accounts belong to a user. Google sign-in uses the OAuth 2.0 authorization-code flow with PKCE and state verification.
- **Community:** `id`, `name`, optional `description`, `visibility` (`PUBLIC` or `PRIVATE`), and `joinPolicy` (`OPEN` or `APPROVAL`), with creation and update timestamps.
- **CommunityMembership:** links a user to a community with a `role` (`OWNER`, `ADMIN`, or `MEMBER`), a `status` (`PENDING`, `ACTIVE`, `REJECTED`, `REMOVED`, or `LEFT`), an optional `joinedAt` timestamp, and `removedAt`, set when a manager removes the person and cleared when a manager lets them back in. A user can have only one membership record per community. Deleting a community deletes its memberships; a user with memberships cannot be deleted.
- **CommunityInvitation:** links an inviting owner or admin to a target user and community, with a `status` (`PENDING`, `ACCEPTED`, `REJECTED`, or `REVOKED`) and an expiration timestamp. Pending invitations expire after seven days.
- **Notification:** stores a user's notification `type`, `title`, `message`, optional resource reference, `eventKey`, creation time, and optional `readAt`. A unique `(userId, eventKey)` constraint makes event delivery idempotent; indexes support chronological inbox reads and unread counts. Notifications are deleted with their user.
- **CommunityEvent:** stores append-only community history with `communityId`, optional `actorId`, `type`, `entityType`, `entityId`, JSON `payload`, and `createdAt`. Database triggers reject updates and deletes.
- **Event:** stores the Nostr-like chat stream and friendship history. Each row has an arrival sequence, optional `communityId`, author, kind, tags, content, and creation time. Community and friendship events use database rows as persistent history.
- **Friendship:** stores the current state of an unordered pair of users. The pair is canonicalized by sorting user IDs, `requesterId` identifies the sender, and `status` is `PENDING` or `ACCEPTED`.
- **Project:** stores a community project with `communityId`, author, title, description, `status`, the community share and timestamps. Only the author can edit it, and only while it is a `DRAFT`.
- **ProjectTask:** a part of the work of a project, with its stack, capacity and percentage of the future profit.
- **TaskParticipation:** who asked to work on a task of a project in execution, and the answer.
- **Proposal:** the current state of a voting, with a copy of the rules in force when it opened; the history is in `Event`.
- **ProposalVoter** and **Vote:** who may vote, frozen when the voting opens, and the one vote of each of them.

### Data model reference

Fields, types and constraints of every table, taken from `prisma/schema.prisma`. `PK` is the primary key, `FK` a foreign key, `?` a nullable column. Unless stated, ids are `cuid` strings and `createdAt` defaults to the insertion time.

```mermaid
erDiagram
    User ||--o{ Session : has
    User ||--o| UserAvatar : "has a photo"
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
    ProjectTask ||--o{ TaskParticipation : receives
    User ||--o{ TaskParticipation : "asks to take part"
    Community ||--o{ Proposal : holds
    Event ||--o| Proposal : "announces (eventId)"
    Event |o--o| Proposal : "closes (resultEventId)"
    Proposal ||--o{ ProposalVoter : "freezes the voters"
    User ||--o{ ProposalVoter : "may vote"
    ProposalVoter ||--o| Vote : casts
    Event ||--o| Vote : records
```

`CommunityEvent` is not drawn: it stores the community id and the actor id as plain strings, with no foreign keys, so the history survives even if the rows it refers to are changed.

| Table                 | Columns                                                                                                                                                                                                                                                                                           | Keys, constraints and indexes                                                                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `User`                | `id` PK, `email` text, `passwordHash` text?, `name` text?, `avatarUrl` text?, `emailNotifications` boolean (default true), `createdAt`                                                                                                                                                            | `email` unique                                                                                                                                                                                                                             |
| `UserAvatar`          | `userId` PK and FK, `mimeType` text, `data` bytes                                                                                                                                                                                                                                                 | FK to `User` with `CASCADE`; at most one photo per user                                                                                                                                                                                    |
| `Session`             | `id` PK (hash of the token), `userId` FK, `expiresAt` timestamp                                                                                                                                                                                                                                   | FK to `User` with `CASCADE`; index on `userId`                                                                                                                                                                                             |
| `OAuthAccount`        | `id` PK, `provider` text, `providerUserId` text, `userId` FK                                                                                                                                                                                                                                      | Unique `(provider, providerUserId)`; FK to `User` with `CASCADE`; index on `userId`                                                                                                                                                        |
| `Community`           | `id` PK, `name` text, `description` text?, `visibility` enum (`PUBLIC`, `PRIVATE`; default `PUBLIC`), `joinPolicy` enum (`OPEN`, `APPROVAL`; default `OPEN`), `createdAt`, `updatedAt`, `deletedAt` timestamp?                                                                                    | `deletedAt` set means soft-deleted; trigram (`pg_trgm`, GIN) indexes on `name` and `description`; partial indexes for public, not deleted communities on `(createdAt, id)`, `(name, id)` and `(joinPolicy, createdAt, id)`                 |
| `CommunityMembership` | `id` PK, `userId` FK, `communityId` FK, `role` enum (`OWNER`, `ADMIN`, `MEMBER`; default `MEMBER`), `status` enum (`PENDING`, `ACTIVE`, `REJECTED`, `REMOVED`, `LEFT`; default `PENDING`), `joinedAt` timestamp?, `removedAt` timestamp?, `lastReadSeq` int (default 0), `createdAt`, `updatedAt` | Unique `(userId, communityId)`; FK to `User` with `RESTRICT`, to `Community` with `CASCADE`; index `(communityId, status)`; partial index on `communityId` of `ACTIVE` rows                                                                |
| `CommunityInvitation` | `id` PK, `communityId` FK, `invitedById` FK, `invitedUserId` FK, `status` enum (`PENDING`, `ACCEPTED`, `REJECTED`, `REVOKED`; default `PENDING`), `createdAt`, `expiresAt`, `updatedAt`                                                                                                           | FKs to `User` with `RESTRICT`, to `Community` with `CASCADE`; one `PENDING` invitation per `(communityId, invitedUserId)`; indexes `(communityId, status)`, `(invitedUserId, status)`, `(invitedById)`                                     |
| `Notification`        | `id` PK, `userId` FK, `type` text, `title` text, `message` text, `resourceType` text?, `resourceId` text?, `eventKey` text, `createdAt`, `readAt` timestamp?                                                                                                                                      | Unique `(userId, eventKey)` (idempotent delivery); FK to `User` with `CASCADE`; indexes `(userId, createdAt)`, `(userId, readAt, createdAt)`                                                                                               |
| `CommunityEvent`      | `id` PK, `communityId` text, `actorId` text?, `type` text, `entityType` text, `entityId` text, `payload` json (default `{}`), `createdAt`                                                                                                                                                         | No foreign keys; index `(communityId, createdAt, id)`; trigger `CommunityEvent_append_only` rejects updates and deletes                                                                                                                    |
| `Event`               | `id` PK, `seq` int (unique, auto-increment, defines the order), `communityId` FK?, `authorId` FK, `kind` int, `tags` json, `content` text, `createdAt`                                                                                                                                            | FKs with `RESTRICT`; index `(communityId, seq)`                                                                                                                                                                                            |
| `Friendship`          | `id` PK, `userAId` FK, `userBId` FK, `requesterId` FK, `status` enum (`PENDING`, `ACCEPTED`; default `PENDING`), `createdAt`, `acceptedAt` timestamp?                                                                                                                                             | Unique `(userAId, userBId)`; `CHECK` `userAId < userBId` (the pair is stored once, in order); FKs to `User` with `CASCADE`; index `(userBId, status)`                                                                                      |
| `Project`             | `id` PK, `communityId` FK, `authorId` FK, `title` text, `description` text, `status` enum (`DRAFT`, `VOTING`, `APPROVED`, `REJECTED`, `EXPIRED`, `EXECUTION`; default `DRAFT`), `communityShare` int (default 0), `createdAt`, `updatedAt`                                                        | FK to `Community` with `CASCADE`, to `User` with `RESTRICT`; `CHECK` `communityShare` from 0 to 100; indexes `(communityId, createdAt)`, `(authorId, status)`                                                                              |
| `ProjectTask`         | `id` PK, `projectId` FK, `title` text, `description` text, `stack` text, `capacity` int, `percent` int, `createdAt`, `updatedAt`                                                                                                                                                                  | FK to `Project` with `CASCADE`; `CHECK` `capacity` of at least 1 and `percent` from 1 to 100; index `(projectId, createdAt)`                                                                                                               |
| `TaskParticipation`   | `id` PK, `taskId` FK, `userId` FK, `status` enum (`PENDING`, `ACCEPTED`, `REFUSED`, `LEFT`; default `PENDING`), `createdAt`, `updatedAt`                                                                                                                                                          | Unique `(taskId, userId)` (one row per person and task); FKs to `ProjectTask` and `User` with `CASCADE`; indexes `(taskId, status)`, `(userId)`                                                                                            |
| `Proposal`            | `id` PK, `communityId` FK, `type` enum (`PROJECT`, `RULES`), `projectId` FK?, `eventId` FK, `resultEventId` FK?, `rules` json, `status` enum (`OPEN`, `APPROVED`, `REJECTED`, `EXPIRED`; default `OPEN`), `createdAt`, `closesAt` timestamp, `closedAt` timestamp?                                | `projectId`, `eventId` and `resultEventId` unique; FKs to `Community`, `Project` and `Event` with `RESTRICT`; index `(communityId, status, closesAt)`                                                                                      |
| `ProposalVoter`       | `proposalId` FK, `userId` FK                                                                                                                                                                                                                                                                      | PK `(proposalId, userId)`; FKs to `Proposal` and `User` with `RESTRICT`; index on `userId`                                                                                                                                                 |
| `Vote`                | `id` PK, `proposalId`, `userId`, `choice` enum (`YES`, `NO`), `objection` enum? (`CHANGE`, `VETO`), `comment` text?, `eventId` FK, `createdAt`                                                                                                                                                    | Unique `(proposalId, userId)` and `eventId`; FK `(proposalId, userId)` to `ProposalVoter` and `eventId` to `Event`, with `RESTRICT`; `CHECK` a Yes has no objection or comment and a No has both; trigger `Vote_immutable` rejects updates |

Relationship cardinalities: a user has at most one profile photo and many sessions, linked accounts, memberships, notifications, events and projects, and is on the voter list of many proposals; a community has many memberships, invitations, events, projects and proposals; a project has many tasks and at most one proposal; a task has many participation requests, at most one per person; a proposal has many voters and each of them casts at most one vote; a membership belongs to exactly one user and one community (and each pair appears once); an event belongs to one author and, optionally, to one community; a friendship links two different users and records who asked.

### How the main features work

- **Community creation:** Authenticated users can create a community with a name (up to 100 characters), optional description (up to 2000 characters), visibility (`PUBLIC` or `PRIVATE`), and join policy (`OPEN` or `APPROVAL`). The creator is added as an `OWNER` with `ACTIVE` status as part of the same database operation. The form is available at `/communities/new`. Two public communities cannot share a name, ignoring letter case: creating one, renaming one or making a private one public with a name another public community already uses is refused with "Já existe uma comunidade pública com esse nome." Private communities can repeat any name, and a removed community frees its name. Communities that already shared a name can still change their other settings. The check runs in the same transaction behind a PostgreSQL advisory lock on the lowercase name, so two requests sent at the same time cannot both take it.
- **Community discovery and details:** `/communities` lists public communities with active-member counts and the viewer's participation state. What is typed in its search form stays when the page data refreshes by itself every few seconds. The home page links to it with **Explorar todas as comunidades**. `/communities/<id>` shows community details, owner, visibility, join policy, and member count. Private-community details are returned only to active members or users with a valid pending invitation.
- **Community join requests:** Authenticated users can request membership in an `APPROVAL` community through `POST /communities/<id>/join-request`. `GET` returns the user's own membership status, and `DELETE` cancels a pending request. Active owners and admins can list pending requests with `GET /communities/<id>/join-requests`, then approve or reject one with `POST /communities/<id>/join-requests/<requestId>/approve` or `/reject`. Approval activates the membership and records `joinedAt`; rejection records `REJECTED`. In an `OPEN` community the same request enters at once, except for someone who was removed: they always wait for an approval, and cancelling that request keeps the removal on record. A private community takes no requests (404), only invitations.
- **Community invitations:** Owners and admins invite people from the **Convidar** button in the members list of the "Sobre a comunidade" panel, which is how a private community gets new members. The dialog lists the inviter's friends who are not members yet and, after two letters, searches people by name (`GET /communities/<id>/invitations/candidates?q=`, up to 8 results, active members left out, pending invitations marked as "Convidado"). The invitation is created through `POST /communities/<id>/invitations`. The invited user retrieves its invitation and can accept or reject it through `POST /communities/invitations/<invitationId>/accept` or `/reject`. Owners and admins can revoke pending invitations through `POST /communities/invitations/<invitationId>/revoke`. Accepting creates or restores an active `MEMBER` membership in a transaction.
- **Leaving a community:** Active members and admins can leave through `POST /communities/<id>/leave`; the membership is preserved with status `LEFT`, and the person leaves the tasks they took part in, which frees their places. An owner may leave only when another active owner remains, preventing a community from losing all ownership. In the community workspace, `Sobre a comunidade` → `Sair da comunidade` asks for confirmation, calls that endpoint and returns to `/communities`; the only owner is told why they cannot leave.
- **Community members and removal:** Active memberships include `joinedAt`. The community service lists active members for public communities and restricts private-community member lists to active members. In the community workspace, `Sobre a comunidade` lists the active members (`CommunityMembers`) with their role and a link to each profile. Owners see `Remover` beside admins and members, admins beside members only (`canManageMember`); after a confirmation it calls `DELETE /communities/<id>/members/<userId>`, which keeps the membership as `REMOVED`, takes the person out of their tasks, notifies the person and closes their chat connection.
- **Participant profiles:** `/perfil/[id]` requires authentication and displays the selected user's public profile fields: name and avatar. It returns 404 when the user does not exist.
- **Notifications:** `/notificacoes` lists the authenticated user's latest notifications, shows unread state, and supports marking one or all as read. The shared navigation shows the unread count. Notifications are created in the same database transaction as relevant community events: invitations sent, accepted, rejected, or revoked; join requests received, approved, or rejected; member departures; and community settings changes. Project, task and voting actions create them too, only for people who are still active members of the community; the author is also told when a task loses someone who left or was removed from the community. Event keys prevent duplicates, and resource references link notifications to accessible communities or invitations.
- **Friendships:** Participant profiles expose `Adicionar amigo`, `Cancelar pedido`, `Aceitar`, `Recusar` and `Remover amigo` according to the relationship state. Requests, acceptance and removal are enforced with the pair and current-state constraints in the database. Friendship actions are persisted as kind `4200` events and friend updates create notifications.
- **Community chat:** Active members enter a community workspace that looks like a chat application. The Svelte client connects to `/ws`, joins an active community room and receives history plus live events. The production entry attaches the WebSocket server to the SvelteKit HTTP server. Server-side rules require membership, validate event structure and allowed kinds, reject oversized or malformed messages and apply rate limits.
- **Project drafts:** Active community members can create project drafts at `/communities/<id>/projects/new`. The draft stores a title, description and author, and remains editable only by the author while its status is `DRAFT`. The edit route prevents editing by other users and rejects projects that are no longer drafts.
- **Voting result rules:** `tally()` in `src/lib/voting/result.ts` is a pure function with no database, network or clock access. It receives the eligible members, the Yes and No votes, the rules that applied when the voting opened (`quorumPercent`, 1 to 100, and `approvalPercent`, 0 to 99; never the community's current rules) and whether the deadline passed, and answers `OPEN`, `APPROVED`, `REJECTED` or `EXPIRED`. The voting closes as soon as the missing votes cannot change the result, or at the deadline. Quorum alone neither closes nor approves it, a tie rejects (Yes must be strictly more than `approvalPercent` of the votes cast) and a deadline without quorum expires the proposal. All comparisons use integers, so there is no rounding.
- **Project lifecycle:** A project moves `DRAFT → VOTING → APPROVED, REJECTED or EXPIRED` (the voting ended without quorum), and an approved project can move to `EXECUTION`; the allowed transitions live in `src/lib/projects/lifecycle.ts` (`COMPLETED` and `CANCELLED` are reserved for the end of the execution and are not used yet). The author submits a draft from the edit page (`POST /communities/<id>/projects/<projectId>/submit`). `submitProject()` runs in one transaction: it locks the community, checks that the caller is the author and still an active member, validates the project (`getSubmissionProblems()`), moves it with an `UPDATE` conditioned on the current status (so concurrent submissions produce exactly one transition) and opens the voting. Owners and admins cannot submit someone else's project. After the submission the project is no longer editable, and a rejected or expired project cannot be submitted again. A draft can only be edited by its author while they are still an active member. `startProjectExecution()` is an explicit author-only step from `APPROVED`: neither the approval nor an owner or admin starts the execution. `applyProjectResult()` is the system call, made inside the transaction that closes a voting, that records the result. Every transition appends a `PROJECT_*` record to the community event history in the same transaction.
- **Opening a voting:** `openProposal()` (`src/lib/server/services/proposal.ts`) does not know about projects: it receives what is being voted on (a project or a change of the community rules) and the rules in force. In the caller's transaction it writes the `Event` of kind 4110 (a complete copy of the proposal, signed by who proposed, validated with zod), the `Proposal` row (current state, deadline and a copy of the rules, which never change for a voting that is already open) and one `ProposalVoter` per member allowed to vote. The list of voters is frozen: members who join later do not vote and members who leave stay in it. `whoCanVote` (`ALL_MEMBERS` or `ADMINS`) and `minMemberDays` decide who is on the list (`src/lib/governance/electorate.ts`). If nobody may vote the submission is undone. The rules come from `getCurrentRuleset()` in `current-ruleset.ts`, which reads the last rules event (kind 4100) of the community, chosen when it was created or changed by a voting. Events signed by the system use the user "Arenium", created by a migration without a password and with an e-mail that can never receive mail; it has no profile page. The chat history carries messages (kind 1), proposals (4110, drawn as cards) and results (4112, drawn as notices); votes (4111) are live only and the conversation preview reads only kind 1.
- **Voting:** `castVote()` (`src/lib/server/services/voting.ts`) is the only way to vote, and it runs from a form action, never from the WebSocket (which only accepts kind 1). In one transaction it locks the community (shared) and the `Proposal` row (`FOR UPDATE`), checks that the voting is open and before the deadline, that the person is on the frozen list and is still an active member, writes the event 4111 and the `Vote` row (unique per person, immutable by a database trigger), counts and asks `tally()`. When the votes still missing cannot change the result the voting closes in the same transaction: event 4112 signed by Arenium, `Proposal` updated and the project moved to `APPROVED`, `REJECTED` or `EXPIRED`. A No needs an objection (`change` or `veto`, a veto counts as a No) and a public comment. There is no scheduler: a voting whose deadline passed is closed by `closeDueProposals()` when someone opens the community or votes, and its `closedAt` is the deadline. After the commit the events are broadcast to whoever has the conversation open, and the card on the page reloads its counts.
- **Voting progress:** the card of a voting shows how many may vote and how many voted, a bar of the turnout against the quorum and, apart from it, the share of Yes and No among the votes cast. Quorum is not approval: it only makes the result count, and the result depends on the Yes and No votes. The numbers come from the server, with the rules copied when the voting opened, and are reloaded when a vote or a result arrives (`src/lib/voting/progress.ts`).
- **Project tasks:** While a project is a `DRAFT`, its author manages its tasks at `/communities/<id>/projects/<projectId>/tasks` (add, edit and remove through the named form actions `add`, `update` and `remove`). A task has a title, a description, a stack, a maximum number of participants (a whole number from 1 to 1000) and a percentage (a whole number from 1 to 100). The percentage is an abstract share of future profit that belongs to the task, not to its participants, and the author also sets the share of the community (a whole number from 0 to 100, which may be 0, saved through the `share` form action): the percentages of the tasks plus the share of the community must add up to exactly 100%, and the share cannot be below the minimum of the community rules (`minCommunityShare`, read when the project is submitted). `getDistributionProblems()` in `src/lib/projects/tasks.ts` checks all of it. On submission the tasks and the community share are copied into the proposal event. A project may have at most 20 tasks. Every write goes through one guard in `src/lib/server/services/project-task.ts`: the project must belong to the community in the URL, the caller must be its author and still an active member, the community must be alive and the project must still be a `DRAFT`. Owners and admins cannot manage someone else's tasks. The guard locks the project row, and the submission takes the same lock before it reads the tasks, so a task can never change while the project is being submitted and a project in `VOTING` always has the distribution that was validated. Values are validated by the same zod schema in the form action and in the service, the form adds the HTML limits, and the database also refuses a capacity below 1 or a percentage outside 1 to 100, and a community share outside 0 to 100. Payments and any financial calculation are out of scope.
- **Task participation:** Once the author starts the execution of an approved project, the active members of the community ask to take part in its tasks on the project page (`/communities/<id>/projects/<projectId>`, form actions `join`, `leave`, `accept`, `refuse` and `start`). The page shows, for every task, the places taken against its capacity and who takes part; the author also sees the requests waiting for an answer. A request waits for the project author, who alone accepts or refuses it; only accepted requests take a place, and a full task takes no new requests. Anyone leaves a task, or cancels a request, without asking anyone, and nobody can take another person out. A member may take part in several tasks of the same project, but has at most one row per task (`TaskParticipation`, unique on task and person, with the status `PENDING`, `ACCEPTED`, `REFUSED` or `LEFT`): asking again reuses it. Every write goes through one guard in `src/lib/server/services/task-participation.ts`: the task must belong to the community in the URL, the community must be alive, the caller must be an active member and the project must be in `EXECUTION`. The guard locks the project row, so two acceptances for the last place are put in line and the capacity is never passed. The percentage stays with the task whatever the number of participants. The approved project card in the chat links to the project page.
- **Event history:** Community domain actions can append immutable records to `CommunityEvent` through `recordCommunityEvent()` inside the same database transaction. Updates and deletes are rejected by triggers. Chat and friendship history use the `Event` table and preserve their content independently of the domain rows.
- **Community event log:** any active member opens **Eventos** in the "Sobre a comunidade" panel. `/communities/<id>/eventos` lists every event of the community (messages, rules, proposals, votes and results) newest first, 20 per page, with the type, author, date and a summary. **Baixar JSON** (`/communities/<id>/eventos/exportar`) downloads all of them oldest first, with their tags and content, plus the `CommunityEvent` history. Non-members and removed communities get 404.
- **Protected profile:** `/perfil` displays the authenticated user's name, email, communities, friends and settings; `/perfil/editar` changes the display name. Name and email are updated only from the current session, so the form cannot edit another account. The email remains read-only.
- **Avatar management:** `/perfil/editar` accepts PNG, JPEG or WebP files up to 2 MB, validates both the signature and Sharp-decoded pixels, and stores the binary image plus MIME type in PostgreSQL. `/avatars/<id>` serves it only to authenticated users, with an immutable private cache key. Removing the photo deletes `UserAvatar` and restores the initial-based fallback everywhere.
- **Friendships and online status:** `/perfil/<id>` exposes the relationship state and friendship actions. The authenticated profile lists received requests and accepted friends. Accepted friends subscribe to presence over `/ws`; the server sends a snapshot and live online/offline changes based on open WebSocket connections, and a friendship or removal immediately refreshes visibility on both sides.
- **Community creation navigation:** After creation, the server redirects to `/communities/<id>`, where the detail page displays the new community and its membership information.
- **Migrations:** Stored in `prisma/migrations` and applied with `npm run db:deploy`; the Compose startup runs this migration job before starting the application.
- **Development migrations:** Use `make db-migrate name=migration_name` to create and apply a migration against the development database.
- **Health check:** `GET /health` returns HTTP 200 when PostgreSQL is reachable and HTTP 503 otherwise.

## Features List

The table contains only behavior present in the current application. Contributors follow the team-confirmed identities and the GitHub issues and pull requests recorded in the repository.

| Feature                       | Description                                                                                                                                   | Team member(s)               | Status      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------- |
| User registration             | Validates input and stores unique accounts with Argon2id password hashes.                                                                     | ailbezer                     | Implemented |
| Login, sessions, and logout   | Authenticates users, creates seven-day sessions and revokes them on logout.                                                                   | ailbezer                     | Implemented |
| Google sign-in                | Authenticates users through Google OAuth 2.0 with authorization code, PKCE, state verification and account linking.                           | ratanaka                     | Implemented |
| Profile completion            | Completes newly authenticated profiles with the required display name.                                                                        | ratanaka                     | Implemented |
| Signed-in home page           | Lists the user's communities and unread chat counts in a protected home view.                                                                 | jhualves                     | Implemented |
| Protected profile             | Displays authenticated account information and profile controls.                                                                              | ratanaka, jhualves, yvieira- | Implemented |
| Profile information           | Allows an authenticated user to edit the display name while keeping the email unchanged.                                                      | jhualves, yvieira-           | Implemented |
| Avatar upload                 | Uploads PNG, JPEG or WebP avatars up to 2 MB, validates the image and restores the name-initial fallback when removed.                        | yvieira-, ailbezer           | Implemented |
| Community creation            | Allows authenticated users to create communities and makes the creator the active owner.                                                      | ailbezer                     | Implemented |
| Community discovery           | Lists public communities and applies text, visibility, participation, sorting and pagination filters.                                         | ailbezer, jhualves, yvieira- | Implemented |
| Community details             | Displays community metadata and participation state according to public/private access rules.                                                 | ailbezer, jhualves           | Implemented |
| Community settings            | Allows the owner to change name, description, visibility and join policy.                                                                     | yvieira-                     | Implemented |
| Community join requests       | Lets users create, inspect and cancel pending requests for approval-based communities.                                                        | ailbezer                     | Implemented |
| Join-request administration   | Lets active owners/admins list, approve and reject pending join requests.                                                                     | ailbezer                     | Implemented |
| Community invitations         | Lets owners/admins invite friends or people found by name and revoke invitations; recipients accept or reject them.                           | ailbezer, ratanaka           | Implemented |
| Community member listing      | Lists active members with their roles and a link to each profile, applying private-community access rules.                                    | ailbezer, ratanaka           | Implemented |
| Leaving a community           | Allows active members to leave, frees their places in tasks and protects the last-owner condition.                                            | ailbezer, ratanaka           | Implemented |
| Member removal                | Lets owners/admins remove members, who then need an approval or an invitation to come back.                                                   | jhualves, ratanaka, yvieira- | Implemented |
| Community rules               | Each community chooses quorum, approval and who votes when it is created, and changes them only by voting.                                    | jhualves                     | Implemented |
| Soft community deletion       | Allows an owner to remove a community through a soft-delete flow and preserves append-only history.                                           | yvieira-                     | Implemented |
| Participant profile           | Provides `/perfil/[id]` for authenticated participant details and friendship actions.                                                         | ailbezer, ratanaka           | Implemented |
| Community notifications       | Persists community, friendship, project, task and voting events and provides an unread inbox and read controls.                               | ailbezer, jhualves, yvieira- | Implemented |
| Friendships                   | Sends, accepts, rejects, cancels and removes friendships between authenticated users.                                                         | jhualves                     | Implemented |
| Friend online status          | Tracks WebSocket connections and shows online/offline status only to accepted friends.                                                        | jhualves                     | Implemented |
| Community chat                | Provides persistent real-time chat for active community members over `/ws`, with history, validation and rate limits.                         | jhualves                     | Implemented |
| Project drafts                | Lets active members create and edit community project drafts and manages the project lifecycle.                                               | ailbezer, yvieira-           | Implemented |
| Project task distribution     | Adds, edits and removes draft tasks, validating capacity and percentages whose sum and community share equal 100%.                            | yvieira-                     | Implemented |
| Task participation            | Lets active members ask to work on tasks of projects in execution; the author accepts or refuses within the capacity.                         | jhualves                     | Implemented |
| Voting proposals              | Submits a project as a proposal and freezes its participants and rules for the voting period.                                                 | yvieira-                     | Implemented |
| Quorum and voting progress    | Shows eligible voters, turnout, quorum and Yes/No proportions in live proposal cards.                                                         | yvieira-                     | Implemented |
| Vote calculation              | Records immutable votes, computes quorum and approval thresholds and closes the proposal with a result event written by the system user.      | yvieira-                     | Implemented |
| Advanced community search     | Searches names/descriptions, filters by entry policy and participation, sorts and paginates results.                                          | ailbezer, yvieira-           | Implemented |
| Data export and import        | Exports personal data in JSON, XML or CSV and validates/bulk-imports project drafts in one transaction.                                       | ailbezer, yvieira-           | Implemented |
| Append-only event history     | Keeps community actions, chat, friendships, rules and votes as events; database triggers block changes to the community history and to votes. | yvieira-                     | Implemented |
| Community event log           | Shows every event of a community to its members, page by page, and exports them as JSON.                                                      | ratanaka                     | Implemented |
| Custom design system          | Provides Tailwind tokens, custom icons and typed reusable Svelte components documented at `/design`.                                          | ratanaka                     | Implemented |
| Privacy and Terms pages       | Publishes accessible `/privacidade` and `/termos` pages with relevant data-handling and usage content.                                        | ailbezer, jhualves           | Implemented |
| Database health check         | Reports HTTP 200 or 503 from `/health` according to PostgreSQL connectivity.                                                                  | ailbezer                     | Implemented |
| Load and concurrency coverage | Exercises concurrent writes, chat, search, friendships, data transfer and page loads in integration/E2E/load tests.                           | yvieira-, ailbezer, jhualves | Implemented |

### Planned or out-of-scope items

| Item                              | Current state                                                                                               |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Payments and financial settlement | Not implemented; project percentages describe distribution rules but do not perform payments or settlement. |

## Modules

| Module                                      | Category           | Points    | Rationale and implementation                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Team member(s)               |
| ------------------------------------------- | ------------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Full-stack framework (SvelteKit)            | Web                | 2 (Major) | SvelteKit uses server-side routes and loads for the backend and Svelte pages for the frontend. The Node adapter provides the production application and server lifecycle.                                                                                                                                                                                                                                                                                                                          | ailbezer                     |
| Real-time features (WebSockets)             | Web                | 2 (Major) | The `/ws` server attaches to the SvelteKit Node server, validates active membership and event structure, persists chat history, applies rate limits, broadcasts efficiently to room members, and handles join/disconnect behavior.                                                                                                                                                                                                                                                                 | jhualves                     |
| Standard user management and authentication | User Management    | 2 (Major) | Server-side sessions and Argon2id authentication protect registration, login and logout. Authenticated users edit their display name, upload or remove a persistent avatar with a generated initial fallback, manage friendships and view profile pages.                                                                                                                                                                                                                                           | ailbezer, jhualves, yvieira- |
| User interaction                            | Web                | 2 (Major) | The application provides participant profiles, persistent community chat, and a friendship system with send, accept, reject, cancel and remove actions plus a friends list.                                                                                                                                                                                                                                                                                                                        | ailbezer, jhualves           |
| Organization system                         | User Management    | 2 (Major) | Communities provide create, read, update and soft-delete operations, member additions/removals, public/private visibility, owner/admin/member roles and community-specific actions.                                                                                                                                                                                                                                                                                                                | ailbezer                     |
| Advanced search                             | Web                | 1 (Minor) | `/communities` searches names and descriptions, filters by entry policy and authenticated participation, sorts by recency/name/member count and paginates 10 results; search parameters remain shareable in the URL.                                                                                                                                                                                                                                                                               | ailbezer, yvieira-           |
| Object-relational mapper (Prisma)           | Web                | 1 (Minor) | Prisma 7 defines the PostgreSQL schema, relations, constraints and migrations, and is used for transactional application data access.                                                                                                                                                                                                                                                                                                                                                              | ailbezer                     |
| Remote authentication (OAuth 2.0)           | User Management    | 1 (Minor) | Google sign-in uses OAuth 2.0 authorization code with PKCE and state validation. Verified identities are linked by provider and external subject, and new users complete their profile.                                                                                                                                                                                                                                                                                                            | ratanaka                     |
| Complete notification system                | Web                | 1 (Minor) | Persistent notifications cover community invitations, join requests, departures, settings changes, friendship requests/acceptance, project drafts and tasks (author only), voting opening, votes and results, execution start and task participation. Event keys prevent duplicate delivery and the inbox supports unread/read actions.                                                                                                                                                            | ailbezer, yvieira-           |
| Server-Side Rendering (SSR)                 | Web                | 1 (Minor) | SvelteKit server loads and server actions render protected and public pages through the Node adapter. This provides server-rendered application content instead of a client-only shell.                                                                                                                                                                                                                                                                                                            | ailbezer, ratanaka           |
| Custom-made design system                   | Web                | 1 (Minor) | Tailwind CSS 4 tokens, 24 custom icons and 19 typed reusable Svelte components provide a consistent palette, typography, radii and accessible states; the `/design` route documents the system.                                                                                                                                                                                                                                                                                                    | ratanaka                     |
| Append-only community event log             | Modules of choice  | 1 (Minor) | This custom module adds transactional, append-only community audit history with sensitive-payload validation and database triggers that reject updates/deletes. It adds traceability and protects historical domain actions.                                                                                                                                                                                                                                                                       | yvieira-                     |
| Data export and import                      | Data and Analytics | 1 (Minor) | The `/perfil/dados` module exports the user's own data in JSON, XML and CSV datasets and bulk-imports projects from validated JSON, CSV or XML files. Limits and parsing rules are checked server-side, and database writes use one transaction.                                                                                                                                                                                                                                                   | ailbezer, yvieira-           |
| Horizontal governance                       | Modules of choice  | 2 (Major) | The governance module implements frozen electorates, project proposals, immutable Yes/No votes with reasons and vetoes, quorum and approval thresholds, pure result calculation, deadline handling and result events written by the system user. Each community chooses its rules when it is created and changes them only by voting; after the approval, members ask to take part in the tasks. Governance rules are copied into each proposal so later rule changes cannot alter an open voting. | ailbezer, jhualves, yvieira- |

**Implemented module points:** 20 (subject to project evaluation). Breakdown: 6 major modules × 2 points = 12 points; 8 minor modules × 1 point = 8 points. This exceeds the project's 19-point bonus threshold and makes the horizontal-governance module an additional major custom module. Each claimed module must be demonstrated during evaluation.

## Individual Contributions

| Member (login) | Specific contributions                                                                                                                                                                                                                                                                                                                                                                                                | Challenges and solutions                                                                                                                                                                                                                                                                                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| _ailbezer_     | Authentication and sessions; standard user profile and avatar management; communities and memberships; advanced community search and pagination; notifications and community lifecycle; integration and E2E tests; project draft creation and editing.                                                                                                                                                                | Coordinating authorization checks across server actions and database transactions; preserving soft-deleted community history; and making integration/E2E setup isolated and repeatable.                                                                                                                                                                                                    |
| _jhualves_     | Community discovery and chat UI; WebSocket chat server and event validation; friendship requests and acceptance/removal; profile community lists; community rules chosen at creation and changed by voting; participation in tasks; open votings on the home and public pages; HTTPS port of the Compose deployment; rules for coming back after a removal.                                                           | Keeping client/server event types aligned, validating active membership for each room and resolving reconnect/rate-limit behavior. Coming back after a removal: cancelling a request used to delete the membership and with it the record of the removal, so it is now kept in `removedAt`.                                                                                                |
| _ratanaka_     | Profile page; complete-profile step after login (`/completar-perfil`); Google sign-in with OAuth 2.0 (state, PKCE, account linking); custom design system (tokens, icons, 19 components and the `/design` showcase); frontend and accessibility audit; members panel with leaving, removal and invitations; unique public names; community event log and its JSON export; dependency audit fix; pull request reviews. | OAuth security: protected the flow with `state` and PKCE, kept the client secret server-side and allowed the external redirect only to Google. Keeping the e2e suite independent of real credentials: the Playwright server uses fake Google credentials and the tests stop at the redirect. Making generic components pass the `resolve()` lint rule: typed `href` as `ResolvedPathname`. |
| _yvieira-_     | Standard user management module: profile information and avatar persistence, fallback behavior and profile presentation; advanced community search and pagination; project, task and voting notifications; append-only community event-log model, Prisma migration, transactional service, sensitive-payload validation and database update/delete guards.                                                            | Preserving history without foreign-key cascades, keeping event writes atomic with domain operations, and defending the append-only invariant at the database level.                                                                                                                                                                                                                        |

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

An AI assistant was used throughout all stages of software development, from the initial suggestions for technology stacks and development tools to the creation of code, code reviews, tests and this README. The assistant was used as a pair-programming and analysis tool: it helped draft implementations and documentation, suggest solutions, explain code, review changes and identify possible improvements.

The team also used AI assistance to document the project and update the README with implemented features such as chat, friendships, project drafts and append-only event history.

All AI-generated suggestions and changes were reviewed by a human team member. Code was validated locally through linting, type checks, builds and the unit, integration and end-to-end test suites, and follows the project's engineering practices for readability, maintainability, security and testing. No AI-generated change was accepted without human review, testing and approval.

## License

Arenium is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).

You may use, study, modify and redistribute this code, including commercially, as long as any distributed or network-hosted version (for example, a deployed instance of the site) makes its complete source code available to its users under the same license.
