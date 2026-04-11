import express from "express";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import { initDb } from "./db.js";
import authRoutes from "./routes/auth.js";
import bookmarkRoutes from "./routes/bookmarks.js";
import collectionRoutes from "./routes/collections.js";

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3300;

app.use(express.json());

// Swagger configuration
const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Markstack API",
      version: "1.0.0",
      description: "Bookmark manager REST API with collections and tagging",
    },
    servers: [{ url: `http://localhost:${PORT}` }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
      schemas: {
        Bookmark: {
          type: "object",
          properties: {
            id: { type: "string" },
            user_id: { type: "string" },
            url: { type: "string" },
            title: { type: "string" },
            description: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
            collection_id: { type: "string", nullable: true },
            created_at: { type: "string" },
            updated_at: { type: "string" },
          },
        },
        Collection: {
          type: "object",
          properties: {
            id: { type: "string" },
            user_id: { type: "string" },
            name: { type: "string" },
            description: { type: "string" },
            created_at: { type: "string" },
          },
        },
      },
    },
  },
  apis: ["./src/routes/*.ts"],
});

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.get("/api-docs.json", (_req, res) => {
  res.json(swaggerSpec);
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/bookmarks", bookmarkRoutes);
app.use("/api/collections", collectionRoutes);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled error:", err.message);
  res.status(500).json({ error: "Internal server error" });
});

// Initialize database and start server
initDb();

app.listen(PORT, () => {
  console.log(`Markstack API running on http://localhost:${PORT}`);
  console.log(`Swagger docs at http://localhost:${PORT}/api-docs`);
});

export default app;
