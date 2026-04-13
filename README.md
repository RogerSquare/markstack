# markstack

> Bookmark manager REST API — JWT auth, pagination, full OpenAPI/Swagger docs. The "boring backend" demo project that proves you can ship one cleanly.

**Live demo:** Clone and `npm install && npm run dev`; Swagger UI at `http://localhost:3000/api-docs`
**Stack:** TypeScript · Express 5 · SQLite (better-sqlite3) · JWT · Swagger/OpenAPI · Vitest
**Status:** Active

## What's interesting technically

OpenAPI spec is the source of truth for the API surface — generated inline via JSDoc-style comments on each route, served at `/api-docs` automatically. Means the spec can never drift from the implementation: if the route handler changes shape, the comment changes with it, and Swagger UI reflects the new spec on next reload. Cuts the "API drift" failure mode that plagues hand-written API docs.

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)
![Swagger](https://img.shields.io/badge/Swagger-85EA2D?logo=swagger&logoColor=black)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

---

## Features

- Full CRUD for bookmarks with URL validation
- JWT-based authentication (register, login, token refresh)
- Organize bookmarks into collections
- Tag bookmarks and filter by tag
- Full-text search across titles, descriptions, and URLs
- Pagination on list endpoints
- Interactive OpenAPI (Swagger) documentation at `/docs`
- Rate limiting on public endpoints

## API Overview

| Method | Endpoint                  | Description                  | Auth     |
|--------|---------------------------|------------------------------|----------|
| POST   | `/api/auth/register`      | Register a new user          | Public   |
| POST   | `/api/auth/login`         | Login and receive JWT token  | Public   |
| GET    | `/api/bookmarks`          | List bookmarks (paginated)   | Required |
| POST   | `/api/bookmarks`          | Create a bookmark            | Required |
| GET    | `/api/bookmarks/:id`      | Get bookmark by ID           | Required |
| PUT    | `/api/bookmarks/:id`      | Update a bookmark            | Required |
| DELETE | `/api/bookmarks/:id`      | Delete a bookmark            | Required |
| GET    | `/api/bookmarks?tag=`     | Filter bookmarks by tag      | Required |
| GET    | `/api/bookmarks?search=`  | Search bookmarks             | Required |
| GET    | `/api/collections`        | List collections             | Required |
| POST   | `/api/collections`        | Create a collection          | Required |
| GET    | `/api/collections/:id`    | Get collection by ID         | Required |
| DELETE | `/api/collections/:id`    | Delete a collection          | Required |

## Quick Start

```bash
git clone https://github.com/your-username/markstack.git
cd markstack
npm install
cp .env.example .env   # configure your environment variables
npm run dev
```

The server starts on `http://localhost:3000` by default. Visit `http://localhost:3000/docs` for the interactive Swagger UI.

## Authentication

markstack uses JSON Web Tokens (JWT) for authentication.

1. **Register** a new account via `POST /api/auth/register`.
2. The response includes a `token` field.
3. Include the token in subsequent requests using the `Authorization` header:
   ```
   Authorization: Bearer <your-token>
   ```
4. Tokens expire after the duration configured in your environment (default: 24 hours). Re-authenticate via `POST /api/auth/login` to obtain a fresh token.

## Example Usage

**Register a new user:**

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username": "alice", "email": "alice@example.com", "password": "MySecurePass123"}'
```

**Login:**

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "alice", "password": "MySecurePass123"}'
```

**Create a bookmark:**

```bash
curl -X POST http://localhost:3000/api/bookmarks \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"url": "https://expressjs.com", "title": "Express.js", "tags": ["node", "api"]}'
```

**List bookmarks:**

```bash
curl http://localhost:3000/api/bookmarks \
  -H "Authorization: Bearer <token>"
```

**Search bookmarks:**

```bash
curl "http://localhost:3000/api/bookmarks?search=express" \
  -H "Authorization: Bearer <token>"
```

## Tech Stack

| Layer         | Technology              |
|---------------|-------------------------|
| Runtime       | Node.js                 |
| Language      | TypeScript              |
| Framework     | Express                 |
| Database      | SQLite (via better-sqlite3) |
| Auth          | JSON Web Tokens (jsonwebtoken) |
| Validation    | Zod                     |
| Documentation | Swagger / OpenAPI 3.0   |
| Testing       | Vitest                  |

## Development

```bash
# Install dependencies
npm install

# Start in development mode with hot reload
npm run dev

# Run tests
npm test

# Lint
npm run lint

# Build for production
npm run build

# Start production server
npm start
```

## License

MIT
