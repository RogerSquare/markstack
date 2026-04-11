import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import app from '../server.js';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

let server: Server;
let baseUrl: string;

// Auth state shared across bookmark/collection tests
let authToken: string;
let userId: string;

const TEST_USER = {
  username: `testuser_${Date.now()}`,
  email: `test_${Date.now()}@example.com`,
  password: 'SecurePass123!',
};

function url(path: string): string {
  return `${baseUrl}${path}`;
}

function authHeaders(token?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token ?? authToken}`,
  };
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
describe('Auth', () => {
  it('POST /api/auth/register - creates user and returns token', async () => {
    const res = await fetch(url('/api/auth/register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(TEST_USER),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toHaveProperty('token');
    expect(typeof body.token).toBe('string');

    // Store for later tests
    authToken = body.token;
    if (body.user?.id) userId = body.user.id;
  });

  it('POST /api/auth/register - rejects duplicate username (409)', async () => {
    const res = await fetch(url('/api/auth/register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(TEST_USER),
    });

    expect(res.status).toBe(409);
  });

  it('POST /api/auth/register - rejects short password (400)', async () => {
    const res = await fetch(url('/api/auth/register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'shortpwuser',
        email: 'short@example.com',
        password: 'ab',
      }),
    });

    expect(res.status).toBe(400);
  });

  it('POST /api/auth/login - returns token for valid credentials', async () => {
    const res = await fetch(url('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: TEST_USER.username,
        password: TEST_USER.password,
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('token');
    expect(typeof body.token).toBe('string');

    // Refresh token in case the register one expired
    authToken = body.token;
  });

  it('POST /api/auth/login - rejects invalid password (401)', async () => {
    const res = await fetch(url('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: TEST_USER.username,
        password: 'WrongPassword999',
      }),
    });

    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// Bookmarks
// ---------------------------------------------------------------------------
describe('Bookmarks', () => {
  let bookmarkId: string;

  it('POST /api/bookmarks - creates bookmark (201)', async () => {
    const res = await fetch(url('/api/bookmarks'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'https://example.com',
        title: 'Example Site',
        description: 'A test bookmark',
        tags: ['test', 'example'],
      }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toHaveProperty('id');
    expect(body.url).toBe('https://example.com');
    expect(body.title).toBe('Example Site');
    bookmarkId = body.id;
  });

  it('POST /api/bookmarks - rejects invalid URL (400)', async () => {
    const res = await fetch(url('/api/bookmarks'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'not-a-valid-url',
        title: 'Bad URL',
      }),
    });

    expect(res.status).toBe(400);
  });

  it('GET /api/bookmarks - returns user bookmarks', async () => {
    const res = await fetch(url('/api/bookmarks'), {
      method: 'GET',
      headers: authHeaders(),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const list = body.data ?? body.bookmarks ?? body;
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /api/bookmarks/:id - returns single bookmark', async () => {
    const res = await fetch(url(`/api/bookmarks/${bookmarkId}`), {
      method: 'GET',
      headers: authHeaders(),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(bookmarkId);
    expect(body.url).toBe('https://example.com');
  });

  it('PUT /api/bookmarks/:id - updates bookmark', async () => {
    const res = await fetch(url(`/api/bookmarks/${bookmarkId}`), {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({
        title: 'Updated Title',
        tags: ['updated', 'react'],
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.title).toBe('Updated Title');
  });

  it('GET /api/bookmarks?tag=react - filters by tag', async () => {
    const res = await fetch(url('/api/bookmarks?tag=react'), {
      method: 'GET',
      headers: authHeaders(),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const list = body.data ?? body.bookmarks ?? body;
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /api/bookmarks?search=Updated - searches bookmarks', async () => {
    const res = await fetch(url('/api/bookmarks?search=Updated'), {
      method: 'GET',
      headers: authHeaders(),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const list = body.data ?? body.bookmarks ?? body;
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThanOrEqual(1);
  });

  it('DELETE /api/bookmarks/:id - deletes bookmark (204)', async () => {
    const res = await fetch(url(`/api/bookmarks/${bookmarkId}`), {
      method: 'DELETE',
      headers: authHeaders(),
    });

    expect(res.status).toBe(204);

    // Confirm it is gone
    const check = await fetch(url(`/api/bookmarks/${bookmarkId}`), {
      method: 'GET',
      headers: authHeaders(),
    });
    expect(check.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------
describe('Collections', () => {
  let collectionId: string;

  it('POST /api/collections - creates collection', async () => {
    const res = await fetch(url('/api/collections'), {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        name: 'Dev Resources',
        description: 'Useful development links',
      }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toHaveProperty('id');
    expect(body.name).toBe('Dev Resources');
    collectionId = body.id;
  });

  it('GET /api/collections - lists collections', async () => {
    const res = await fetch(url('/api/collections'), {
      method: 'GET',
      headers: authHeaders(),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const list = body.data ?? body.collections ?? body;
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBeGreaterThanOrEqual(1);
  });

  it('DELETE /api/collections/:id - deletes collection', async () => {
    const res = await fetch(url(`/api/collections/${collectionId}`), {
      method: 'DELETE',
      headers: authHeaders(),
    });

    expect([200, 204]).toContain(res.status);

    // Confirm deletion
    const check = await fetch(url(`/api/collections/${collectionId}`), {
      method: 'GET',
      headers: authHeaders(),
    });
    expect(check.status).toBe(404);
  });
});
