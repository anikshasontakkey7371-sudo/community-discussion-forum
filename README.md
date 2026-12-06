# NexusForum — Full-Stack Community Discussion Forum & Real-Time Chat

A production-quality community platform combining the structured long-form threads of **Reddit / Discourse** with the real-time channels and direct messaging of **Discord**, styled with a clean **Linear**-inspired light/dark interface.

---

## Architecture & Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 14 (App Router), TypeScript, Tailwind CSS, shadcn/ui (Radix), Lucide React, React Hook Form, Zod, `next-themes` |
| **Backend** | NestJS 10, Node.js, Prisma ORM, PostgreSQL 16, JWT (Access + Refresh), Passport, Swagger (`/api/docs`) |
| **Real-Time** | Socket.IO 4, Redis 7 (`@socket.io/redis-adapter` + multi-tab presence tracking) |
| **Search & Jobs** | Meilisearch v1.11, BullMQ background workers (`search-sync`, `email-jobs`) |
| **Object Storage** | MinIO / S3-compatible uploads (`@aws-sdk/client-s3`) |
| **Security** | `bcryptjs`, Helmet headers, CORS, Throttler rate-limiting, `class-validator` DTOs, RBAC (`ADMIN`, `MODERATOR`, `MEMBER`) |

---

## Project Structure

```text
├── apps/
│   ├── api/                  # NestJS REST + Socket.IO backend + Prisma
│   │   ├── prisma/           # schema.prisma, SQL migrations, seed.ts
│   │   ├── src/              # Modular NestJS modules (Auth, Users, Posts, Comments, Votes, Chat, Notifications, Search, Moderation, Files, Queue)
│   │   └── test/             # E2E tests
│   └── web/                  # Next.js App Router frontend
│       ├── src/app/          # Landing, Auth, Feed, Categories, Posts, Chat, Profiles, Notifications, Search, Moderation, Admin
│       ├── src/components/   # UI primitives, AppShell, Markdown/Forum, Chat
│       └── tests/            # Vitest + React Testing Library tests
├── docker-compose.yml        # PostgreSQL, Redis, Meilisearch, MinIO (+ optional full-stack api/web)
├── .env.example              # Environment configuration template
└── package.json              # Workspace scripts
```

---

## Prerequisites

- **Node.js** `>= 20.0.0` and **npm** `>= 10.0.0`
- **Docker** & **Docker Compose** (for PostgreSQL, Redis, Meilisearch, and MinIO)

---

## Quick Start (Local Development)

### 1. Configure Environment Variables

Copy the example environment file to the root and API folder (or load from root):

```bash
cp .env.example .env
cp .env.example apps/api/.env
```

### 2. Start Infrastructure Services

```bash
docker compose up -d postgres redis meilisearch minio minio-init
```

This starts:
- PostgreSQL on `localhost:5432`
- Redis on `localhost:6379`
- Meilisearch on `localhost:7700`
- MinIO S3 API on `localhost:9000` (Web Console on `http://localhost:9001`)

### 3. Install Dependencies

```bash
npm install
```

### 4. Run Prisma Migrations & Seed Data

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

### 5. Start Backend & Frontend

In terminal 1 (NestJS API + Socket.IO):
```bash
npm run dev:api
```

In terminal 2 (Next.js Frontend):
```bash
npm run dev:web
```

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:4000/api/v1
- **Swagger API Docs**: http://localhost:4000/api/docs

---

## Seeded Demo Accounts

All seeded accounts use the password: **`Password123!`**

| Role | Email | Username |
| --- | --- | --- |
| **Admin** | `admin@nexusforum.dev` | `elena_admin` |
| **Moderator** | `mod@nexusforum.dev` | `marcus_mod` |
| **Member** | `alice@nexusforum.dev` | `alice_dev` |
| **Member** | `devon@nexusforum.dev` | `devon_k` |
| **Member** | `priya@nexusforum.dev` | `priya_ux` |

---

## Full-Stack Docker Compose (Optional)

To build and run the entire stack (including `api` and `web` containers) via Docker Compose:

```bash
docker compose --profile full up --build -d
```

---

## Socket.IO Real-Time Events

Connections authenticate via JWT (`socket.handshake.auth.token`).

| Event | Direction | Purpose |
| --- | --- | --- |
| `room:join` / `room:leave` | Client -> Server | Join or leave a chat channel room |
| `message:send` | Client -> Server | Persist message in PostgreSQL & broadcast |
| `message:new` | Server -> Room | Real-time message delivery |
| `typing:start` / `typing:stop` | Bidirectional | Live typing indicator in active channel/DM |
| `presence:online` / `presence:offline` | Server -> Clients | Redis-backed multi-tab online presence |
| `notification:new` | Server -> User | Real-time reply, mention, DM, and system alerts |

---

## Automated Tests & Typechecks

```bash
# Backend unit tests
npm run test --workspace=apps/api

# Backend E2E tests (requires Postgres/Redis running)
npm run test:e2e --workspace=apps/api

# Frontend component tests
npm run test --workspace=apps/web

# Typecheck & production builds
npm run typecheck --workspace=apps/api
npm run typecheck --workspace=apps/web
npm run build
```
