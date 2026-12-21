# NEXCHAT — Real-Time Chat Application

**Connect. Communicate. Collaborate.**

A production-oriented, microservices-based Real-Time Chat Application built with **React, TypeScript, Tailwind CSS, Node.js, Express (ES Modules), MongoDB, Mongoose, Socket.IO, Redis, JWT, bcrypt, Multer, and Zod**.

---

## Architecture Overview

NEXCHAT uses a **true multi-process microservices backend** fronted by an **API Gateway** that also hosts the **Socket.IO** server with the **Redis Adapter** for horizontal scaling:

```
Frontend (React + TypeScript + Vite :5173)
   │  REST (HTTP-only JWT cookie) + Socket.IO WebSocket
   ▼
API Gateway + Socket.IO (:5000)  ◄──► Redis (:6379) [Adapter + Multi-Tab Presence]
   ├── /api/auth/*          ──► Auth Service (:5001)         ──► MongoDB
   ├── /api/users/*         ──► User Service (:5002)         ──► MongoDB + Redis
   ├── /api/conversations/* ──► Conversation Service (:5003) ──► MongoDB + Redis
   ├── /api/messages/*      ──► Message Service (:5004)      ──► MongoDB
   └── /api/files/*         ──► Message Service (:5004)      ──► Local Uploads + MongoDB
```

### Inter-Service HTTP Communication
- **API Gateway** verifies JWT at the edge, strips untrusted `x-user-*` headers, and forwards verified identity headers + a shared `x-internal-service-secret` to microservices (which also verify direct JWTs when called standalone).
- **Conversation Service** calls **User Service** (`POST /internal/users/batch`) to validate members and enrich profiles with live Redis presence.
- **Message Service** calls **Conversation Service** (`GET /internal/conversations/:id/membership/:userId` and `PATCH /internal/conversations/:id/last-message`) for strict authorization and inbox preview updates.
- **Socket.IO Layer** verifies room joins, message writes, delivery/read receipts via HTTP calls to **Conversation Service** and **Message Service**, and updates `lastSeen` on **User Service**.

---

## Key Features

- **Authentication & Security:** HTTP-only JWT cookies, bcrypt hashing (12 rounds), Helmet, CORS, rate limiting (auth/upload/API), NoSQL operator sanitization, Zod validation on every REST route & Socket.IO event, zero mass assignment, strict authorization.
- **Real-Time Messaging:** Instant Socket.IO messaging with optimistic UI updates reconciled by unique `clientMessageId`, unique MongoDB compound index deduplication, automatic reconnection banner & resync.
- **Redis Presence & Multi-Tab Tracking:** Redis Set per user (`presence:user:<id>:sockets`) with TTL + heartbeat refresh; closing one tab never falsely marks a user offline. Uses `@socket.io/redis-adapter` for distributed scaling across instances.
- **Typing Indicators:** Ephemeral (never saved in MongoDB) with auto-timeout & disconnect cleanup.
- **Delivery & Read Receipts:** Three states (Sent ✓, Delivered ✓✓, Read highlighted ✓✓) with **recipient-specific tracking for group conversations**.
- **Cursor-Based Pagination:** Upward infinite scroll with exact scroll-position preservation (`scrollHeight` delta).
- **File & Image Sharing:** Multer uploads supporting `JPEG`, `JPG`, `PNG`, `WEBP`, `PDF`, `DOC`, `DOCX`, `TXT` with extension + MIME + **magic-byte content validation**, safe UUID filenames, image lightbox previews, and document downloads.
- **Group Management:** Create groups with image/description/multi-select members, admin-only add/remove/edit, leave group with automatic admin handoff, and shared media/files drawer.
- **Responsive Premium UI:** Dark navy & indigo SaaS interface — 3-panel desktop layout, collapsible info panel, dedicated mobile list/chat screens, skeleton loaders, toast notifications, confirmation dialogs, and empty states.

---

## Prerequisites

- **Node.js** v18+ (tested on v24.21.0)
- **MongoDB** v6+ running on `127.0.0.1:27017`
- **Redis** v6+ running on `127.0.0.1:6379` (recommended for distributed Socket.IO adapter & Redis presence)

### Starting MongoDB and Redis

**Option 1 — Docker Compose (recommended for Redis + MongoDB):**
```bash
docker compose up -d mongo redis
```

**Option 2 — Windows local services:**
- **MongoDB:** Install MongoDB Community Server (runs as a Windows Service on port `27017`).
- **Redis:** Install via Memurai / WSL2 (`sudo service redis-server start`) / Docker (`docker run -p 6379:6379 redis:7-alpine`).

> **Local Development Fallback Note:** If a local Redis server is not installed yet during development, `backend/.env` supports `ALLOW_REDIS_FALLBACK=true` (development only). When Redis is unreachable, the server logs a clear warning and uses an in-memory TTL-backed presence store + default Socket.IO adapter so you can still develop and test immediately. In production (`NODE_ENV=production`), Redis is strictly required.

---

## Quick Start (Local Development)

### 1. Configure Environment Variables

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Generate strong secrets for `JWT_SECRET` and `INTERNAL_SERVICE_SECRET` inside `backend/.env`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 2. Install All Dependencies

```bash
npm run install:all
```

### 3. Run All Services Concurrently (5 Backend Processes + Frontend)

```bash
npm run dev
```

Or run individually:
```bash
# Backend microservices separately
npm --prefix backend run dev:auth          # :5001
npm --prefix backend run dev:user          # :5002
npm --prefix backend run dev:conversation  # :5003
npm --prefix backend run dev:message       # :5004
npm --prefix backend run dev:gateway       # :5000 (API Gateway + Socket.IO)

# Frontend
npm --prefix frontend run dev              # :5173
```

Open **http://localhost:5173** in your browser.

---

## Running with Full Docker Compose

```bash
docker compose up --build
```

---

## Running Tests & Verification

1. Start all backend services (`npm run dev:backend`).
2. Run the automated end-to-end verification suite:
```bash
npm run test:e2e
```
This tests registration, duplicate prevention, login, invalid credentials, unauthenticated rejection, user search, self-chat prevention, duplicate direct chat prevention, unauthorized room/message blocking, empty message rejection, `clientMessageId` deduplication, executable/spoofed file upload rejection, valid document upload, cursor pagination, group creation & RBAC, real-time Socket.IO messaging, typing indicators, delivery receipts, and read receipts.

3. Type-check and build the frontend:
```bash
npm run typecheck
npm run build:frontend
```

---

## Project Structure

```
nexchat/
  frontend/
    src/
      components/   (common, chat, sidebar, modals)
      pages/        (Login, Register, Dashboard, Profile, Settings)
      context/      (AuthContext, SocketContext, ToastContext)
      hooks/        (useDebounce)
      services/     (Axios API client & typed endpoint wrappers)
      socket/       (Socket.IO singleton client)
      types/        (TypeScript interfaces)
      schemas/      (Zod schemas)
      utils/        (formatting & URL helpers)
      routes/       (ProtectedRoute, GuestRoute)
  backend/
    api-gateway/    (Express proxy + Socket.IO + Redis Adapter + presence)
    services/
      auth-service/
      user-service/
      conversation-service/
      message-service/
    shared/         (configuration, middleware, models, validators, utilities)
    scripts/        (verify-e2e.js)
    uploads/        (images, files, avatars, groups)
  docker-compose.yml
  API_DOCUMENTATION.md
  README.md
```

See [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for the complete REST API and Socket.IO event contract.
