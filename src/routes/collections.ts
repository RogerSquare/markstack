import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { db } from "../db.js";
import { authenticate, type AuthRequest } from "../auth.js";

const router = Router();

router.use(authenticate);

function getParam(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * @openapi
 * /api/collections:
 *   get:
 *     tags: [Collections]
 *     summary: List all collections for the authenticated user
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of collections with bookmark counts
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     allOf:
 *                       - $ref: '#/components/schemas/Collection'
 *                       - type: object
 *                         properties:
 *                           bookmark_count:
 *                             type: integer
 *       401:
 *         description: Unauthorized
 */
router.get("/", (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT c.*, COUNT(b.id) as bookmark_count
       FROM collections c
       LEFT JOIN bookmarks b ON b.collection_id = c.id
       WHERE c.user_id = ?
       GROUP BY c.id
       ORDER BY c.created_at DESC`
    )
    .all(req.user!.id);

  res.json({ data: rows });
});

/**
 * @openapi
 * /api/collections:
 *   post:
 *     tags: [Collections]
 *     summary: Create a new collection
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       201:
 *         description: Collection created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Collection'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 */
router.post("/", (req: AuthRequest, res) => {
  const { name, description } = req.body;

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    res.status(400).json({ error: "Collection name is required" });
    return;
  }

  const id = uuidv4();

  db.prepare(
    "INSERT INTO collections (id, user_id, name, description) VALUES (?, ?, ?, ?)"
  ).run(id, req.user!.id, name.trim(), description || "");

  const row = db.prepare("SELECT * FROM collections WHERE id = ?").get(id);

  res.status(201).json(row);
});

/**
 * @openapi
 * /api/collections/{id}:
 *   put:
 *     tags: [Collections]
 *     summary: Update a collection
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
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       200:
 *         description: Collection updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Collection'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Collection not found
 */
router.put("/:id", (req: AuthRequest, res) => {
  const id = getParam(req.params.id);

  const existing = db
    .prepare("SELECT * FROM collections WHERE id = ? AND user_id = ?")
    .get(id, req.user!.id);

  if (!existing) {
    res.status(404).json({ error: "Collection not found" });
    return;
  }

  const { name, description } = req.body;

  if (name !== undefined && (typeof name !== "string" || name.trim().length === 0)) {
    res.status(400).json({ error: "Collection name cannot be empty" });
    return;
  }

  const updates: string[] = [];
  const params: unknown[] = [];

  if (name !== undefined) {
    updates.push("name = ?");
    params.push(name.trim());
  }
  if (description !== undefined) {
    updates.push("description = ?");
    params.push(description);
  }

  if (updates.length === 0) {
    res.status(400).json({ error: "No fields to update" });
    return;
  }

  params.push(id, req.user!.id);

  db.prepare(
    `UPDATE collections SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`
  ).run(...params);

  const row = db.prepare("SELECT * FROM collections WHERE id = ?").get(id);

  res.json(row);
});

/**
 * @openapi
 * /api/collections/{id}:
 *   delete:
 *     tags: [Collections]
 *     summary: Delete a collection (bookmarks are kept with null collection_id)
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
 *         description: Collection deleted
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Collection not found
 */
router.delete("/:id", (req: AuthRequest, res) => {
  const id = getParam(req.params.id);

  const result = db
    .prepare("DELETE FROM collections WHERE id = ? AND user_id = ?")
    .run(id, req.user!.id);

  if (result.changes === 0) {
    res.status(404).json({ error: "Collection not found" });
    return;
  }

  res.status(204).send();
});

export default router;
