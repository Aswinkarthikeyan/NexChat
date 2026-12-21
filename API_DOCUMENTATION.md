# NEXCHAT API & Socket.IO Documentation

Base URL (via API Gateway): `http://localhost:5000`

All protected endpoints authenticate via the HTTP-only cookie `nexchat_token` (or `Authorization: Bearer <token>`).

Standard response envelope:
```json
{
  "success": true,
  "message": "Human readable message",
  "data": {},
  "pagination": {}
}
```

---

## 1. System Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | Public | Aggregated health across Gateway, all 4 microservices, MongoDB, and Redis mode |
| GET | `/api/presence/online` | Required | Lists currently online user IDs from Redis presence store |

---

## 2. Authentication Service (`/api/auth`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public (Rate-limited) | Register user (JSON or `multipart/form-data` with optional `profileImage`). Sets HTTP-only JWT cookie. |
| POST | `/api/auth/login` | Public (Rate-limited) | Authenticate user with email & password. Sets HTTP-only JWT cookie. |
| POST | `/api/auth/logout` | Public | Clears authentication cookie. |
| GET | `/api/auth/me` | Required | Returns the currently authenticated sanitized user object. |

**Password Complexity:** Minimum 8 chars, at least 1 uppercase, 1 lowercase, 1 number, and 1 special character.

---

## 3. User Service (`/api/users`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/users?page=1&limit=30` | Required | List registered users (excludes current user & password hashes) with online status. |
| GET | `/api/users/search?q=term&page=1&limit=30` | Required | Search users by name or email (regex-escaped). |
| GET | `/api/users/:userId` | Required | Get sanitized profile + online status for a user. |
| GET | `/api/users/:userId/status` | Required | Get live Redis online status & `lastSeen` timestamp. |
| PUT | `/api/users/profile` | Required | Update `name`, `bio`, or upload `profileImage`. |
| POST | `/api/users/avatar` | Required | Upload profile image (`JPEG`, `JPG`, `PNG`, `WEBP`, max 5 MB). |

---

## 4. Conversation Service (`/api/conversations`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/conversations` | Required | Create or retrieve existing 1:1 direct conversation (`{ participantId }`). Prevents self-chat & duplicates. |
| GET | `/api/conversations` | Required | List all conversations for current user sorted by `lastMessageAt`, including accurate unread counts & live presence. |
| GET | `/api/conversations/:conversationId` | Member only | Fetch conversation details. |
| POST | `/api/conversations/group` | Required | Create group conversation (`name`, `description`, `memberIds[]`, optional `image`). Creator becomes admin. |
| PUT | `/api/conversations/:conversationId` | Admin only | Update group `name`, `description`, or `image`. |
| POST | `/api/conversations/:conversationId/members` | Admin only | Add unique members (`{ memberIds: [] }`). |
| DELETE | `/api/conversations/:conversationId/members/:userId` | Admin or Self | Remove member from group (or leave if self). Promotes next admin if last admin leaves. |
| POST | `/api/conversations/:conversationId/leave` | Member only | Leave group conversation. |

---

## 5. Message Service (`/api/messages` & `/api/files`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/messages/:conversationId?limit=30&before=<cursor>` | Member only | Cursor-based paginated history returned in chronological ascending order. |
| GET | `/api/messages/:conversationId/media` | Member only | Returns shared `images[]` and `files[]` for the info panel. |
| POST | `/api/messages` | Member only | Send message (`conversationId`, `clientMessageId`, `messageType`, `content`, optional `attachment`). Deduplicates via unique compound index. |
| PATCH | `/api/messages/:messageId/delivered` | Member only | Records recipient-specific delivery receipt. |
| PATCH | `/api/messages/:messageId/read` | Member only | Records recipient-specific read receipt (also marks delivered). |
| PATCH | `/api/messages/conversation/:conversationId/read` | Member only | Marks all unread messages in a conversation as read for current user. |
| POST | `/api/files/upload` | Required (Rate-limited) | Upload `file` (`JPEG`, `JPG`, `PNG`, `WEBP`, `PDF`, `DOC`, `DOCX`, `TXT`, max 10 MB) with magic-byte content validation. |

---

## 6. Socket.IO Events

Authenticate using the HTTP-only `nexchat_token` cookie sent automatically on handshake (or `auth: { token }`).

### Client → Server
| Event | Payload | Authorization & Validation |
|---|---|---|
| `join_conversation` | `{ conversationId }` | Verified via Conversation Service membership HTTP call |
| `leave_conversation` | `{ conversationId }` | Leaves room & stops typing indicator |
| `send_message` | `{ conversationId, clientMessageId, messageType, content, attachment }` | Validated with Zod + persisted via Message Service + broadcast to members |
| `typing_start` | `{ conversationId }` | Ephemeral; auto-stops after 5s timeout or disconnect |
| `typing_stop` | `{ conversationId }` | Clears typing indicator immediately |
| `message_delivered` | `{ conversationId, messageId }` | Persists recipient-specific delivery receipt & broadcasts |
| `message_read` | `{ conversationId, messageId? }` | Marks single message or entire conversation read & broadcasts |
| `notify_conversation_updated` | `{ conversationId }` | Prompts member clients to refresh conversation list |

### Server → Client
| Event | Payload |
|---|---|
| `presence_snapshot` | `{ onlineUserIds: string[] }` |
| `user_online` | `{ userId, isOnline: true, timestamp }` |
| `user_offline` | `{ userId, isOnline: false, lastSeen }` |
| `receive_message` | `{ message }` |
| `typing_start` | `{ conversationId, userId, userName }` |
| `typing_stop` | `{ conversationId, userId, userName }` |
| `message_delivered` | `{ conversationId, messageId, userId, deliveredTo }` |
| `message_read` | `{ conversationId, messageIds, userId, readAt }` |
| `conversation_updated` | `{ conversationId }` |
| `socket_error` | `{ event, message, errors? }` |
