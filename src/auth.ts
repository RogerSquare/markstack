import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { db } from "./db.js";

const JWT_SECRET = process.env.JWT_SECRET || "markstack-dev-secret-change-in-production";

export interface AuthUser {
  id: string;
  username: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid Authorization header" });
    return;
  }

  const token = header.slice(7);

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: string; username: string };

    const user = db
      .prepare("SELECT id, username FROM users WHERE id = ?")
      .get(payload.userId) as { id: string; username: string } | undefined;

    if (!user) {
      res.status(401).json({ error: "User not found" });
      return;
    }

    req.user = { id: user.id, username: user.username };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function generateToken(userId: string, username: string): string {
  return jwt.sign({ userId, username }, JWT_SECRET, { expiresIn: "24h" });
}
