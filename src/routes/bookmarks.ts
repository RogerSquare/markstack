import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { db } from "../db.js";
import { authenticate, type AuthRequest } from "../auth.js";

const router = Router();

router.use(authenticate);

function getParam(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

function isValidUrl(str: string): boolean {
  try {
    const url = new URL(str);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * @openapi
 * /api/bookmarks/tags:
 *   get:
 *     tags: [Bookmarks]
 *     summary: List all unique tags for the authenticated user
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of unique tags
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: string
 *       401:
 *         description: Unauthorized
 */
router.get("/tags", (req: AuthRequest, res) => {
  const rows = db
    .prepare("SELECT tags FROM bookmarks WHERE user_id = ?")
    .all(req.user!.id) as { tags: string }[];

  const tagSet = new Set<string>();
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.tags) as string[];
      for (const tag of parsed) {
        tagSet.add(tag);
      }
    } catch {
      // skip malformed tags
    }
  }

  res.json({ data: Array.from(tagSet).sort() });
});

/**
 * @openapi
 * /api/bookmarks:
 *   get:
 *     tags: [Bookmarks]
 *     summary: List bookmarks for the authenticated user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *       - in: query
 *         name: tag
 *         schema:
 *           type: string
 *         description: Filter by tag
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search in title and description
 *       - in: query
 *         name: collection
 *         schema:
 *           type: string
 *         description: Filter by collection ID
 *     responses:
 *       200:
 *         description: Paginated list of bookmarks
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Bookmark'
 *                 meta:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     total:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *       401:
 *         description: Unauthorized
 */
router.get("/", (req: AuthRequest, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
  const tag = req.query.tag as string | undefined;
  const search = req.query.search as string | undefined;
  const collectionId = req.query.collection as string | undefined;

  const conditions: string[] = ["user_id = ?"];
  const params: unknown[] = [req.user!.id];

  if (tag) {
    conditions.push("tags LIKE ?");
    params.push(`%"${tag}"%`);
  }

  if (search) {
    conditions.push("(title LIKE ? OR description LIKE ?)");
    params.push(`%${search}%`, `%${search}%`);
  }

  if (collectionId) {
    conditions.push("collection_id = ?");
    params.push(collectionId);
  }

  const where = conditions.join(" AND ");

  const countRow = db
    .prepare(`SELECT COUNT(*) as count FROM bookmarks WHERE ${where}`)
    .get(...params) as { count: number };
  const total = countRow.count;
  const totalPages = Math.ceil(total / limit);
  const offset = (page - 1) * limit;

  const rows = db
    .prepare(`SELECT * FROM bookmarks WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as Record<string, unknown>[];

  const data = rows.map((row) => ({
    ...row,
    tags: JSON.parse(row.tags as string),
  }));

  res.json({
    data,
    meta: { page, limit, total, totalPages },
  });
});

/**
 * @openapi
 * /api/bookmarks/{id}:
 *   get:
 *     tags: [Bookmarks]
 *     summary: Get a single bookmark by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Bookmark found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Bookmark'
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Bookmark not found
 */
router.get("/:id", (req: AuthRequest, res) => {
  const id = getParam(req.params.id);

  const row = db
    .prepare("SELECT * FROM bookmarks WHERE id = ? AND user_id = ?")
    .get(id, req.user!.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: "Bookmark not found" });
    return;
  }

  res.json({ ...row, tags: JSON.parse(row.tags as string) });
});

/**
 * @openapi
 * /api/bookmarks:
 *   post:
 *     tags: [Bookmarks]
 *     summary: Create a new bookmark
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [url, title]
 *             properties:
 *               url:
 *                 type: string
 *                 format: uri
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               tags:
 *                 type: array
 *                 items:
 *                   type: string
 *               collection_id:
 *                 type: string
 *     responses:
 *       201:
 *         description: Bookmark created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Bookmark'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 */
router.post("/", (req: AuthRequest, res) => {
  const { url, title, description, tags, collection_id } = req.body;

  if (!url || typeof url !== "string" || !isValidUrl(url)) {
    res.status(400).json({ error: "A valid URL (http/https) is required" });
    return;
  }

  if (!title || typeof title !== "string" || title.trim().length === 0) {
    res.status(400).json({ error: "Title is required" });
    return;
  }

  if (tags && !Array.isArray(tags)) {
    res.status(400).json({ error: "Tags must be an array of strings" });
    return;
  }

  if (collection_id) {
    const collection = db
      .prepare("SELECT id FROM collections WHERE id = ? AND user_id = ?")
      .get(collection_id, req.user!.id);
    if (!collection) {
      res.status(400).json({ error: "Collection not found" });
      return;
    }
  }

  const id = uuidv4();
  const tagsJson = JSON.stringify(tags || []);

  db.prepare(
    `INSERT INTO bookmarks (id, user_id, url, title, description, tags, collection_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, req.user!.id, url, title.trim(), description || "", tagsJson, collection_id || null);

  const row = db.prepare("SELECT * FROM bookmarks WHERE id = ?").get(id) as Record<string, unknown>;

  res.status(201).json({ ...row, tags: JSON.parse(row.tags as string) });
});

/**
 * @openapi
 * /api/bookmarks/{id}:
 *   put:
 *     tags: [Bookmarks]
 *     summary: Update a bookmark
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               url:
 *                 type: string
 *                 format: uri
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               tags:
 *                 type: array
 *                 items:
 *                   type: string
 *               collection_id:
 *                 type: string
 *                 nullable: true
 *     responses:
 *       200:
 *         description: Bookmark updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Bookmark'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Bookmark not found
 */
router.put("/:id", (req: AuthRequest, res) => {
  const id = getParam(req.params.id);

  const existing = db
    .prepare("SELECT * FROM bookmarks WHERE id = ? AND user_id = ?")
    .get(id, req.user!.id) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: "Bookmark not found" });
    return;
  }

  const { url, title, description, tags, collection_id } = req.body;

  if (url !== undefined && (!isValidUrl(url) || typeof url !== "string")) {
    res.status(400).json({ error: "A valid URL (http/https) is required" });
    return;
  }

  if (title !== undefined && (typeof title !== "string" || title.trim().length === 0)) {
    res.status(400).json({ error: "Title cannot be empty" });
    return;
  }

  if (tags !== undefined && !Array.isArray(tags)) {
    res.status(400).json({ error: "Tags must be an array of strings" });
    return;
  }

  if (collection_id !== undefined && collection_id !== null) {
    const collection = db
      .prepare("SELECT id FROM collections WHERE id = ? AND user_id = ?")
      .get(collection_id, req.user!.id);
    if (!collection) {
      res.status(400).json({ error: "Collection not found" });
      return;
    }
  }

  const updates: string[] = [];
  const params: unknown[] = [];

  if (url !== undefined) {
    updates.push("url = ?");
    params.push(url);
  }
  if (title !== undefined) {
    updates.push("title = ?");
    params.push(title.trim());
  }
  if (description !== undefined) {
    updates.push("description = ?");
    params.push(description);
  }
  if (tags !== undefined) {
    updates.push("tags = ?");
    params.push(JSON.stringify(tags));
  }
  if (collection_id !== undefined) {
    updates.push("collection_id = ?");
    params.push(collection_id);
  }

  if (updates.length === 0) {
    res.status(400).json({ error: "No fields to update" });
    return;
  }

  updates.push("updated_at = datetime('now')");
  params.push(id, req.user!.id);

  db.prepare(
    `UPDATE bookmarks SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`
  ).run(...params);

  const row = db.prepare("SELECT * FROM bookmarks WHERE id = ?").get(id) as Record<string, unknown>;

  res.json({ ...row, tags: JSON.parse(row.tags as string) });
});

/**
 * @openapi
 * /api/bookmarks/{id}:
 *   delete:
 *     tags: [Bookmarks]
 *     summary: Delete a bookmark
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Bookmark deleted
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Bookmark not found
 */
router.delete("/:id", (req: AuthRequest, res) => {
  const id = getParam(req.params.id);

  const result = db
    .prepare("DELETE FROM bookmarks WHERE id = ? AND user_id = ?")
    .run(id, req.user!.id);

  if (result.changes === 0) {
    res.status(404).json({ error: "Bookmark not found" });
    return;
  }

  res.status(204).send();
});

export default router;
