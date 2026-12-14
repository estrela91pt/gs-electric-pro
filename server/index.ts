import "dotenv/config";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import express, { type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import session from "express-session";
import helmet from "helmet";
import { z } from "zod";

const here = dirname(fileURLToPath(import.meta.url));
const dbPath = resolve(process.env.DATABASE_PATH ?? "./data/gs-electric-pro.sqlite");
mkdirSync(dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
const appliedMigrations = new Set(
  (db.prepare("SELECT version FROM schema_migrations").all() as { version: string }[]).map((row) => row.version),
);
for (const migration of readdirSync(resolve(here, "migrations")).filter((file) => file.endsWith(".sql")).sort()) {
  if (appliedMigrations.has(migration)) continue;
  const applyMigration = db.transaction(() => {
    db.exec(readFileSync(resolve(here, "migrations", migration), "utf8"));
    db.prepare("INSERT INTO schema_migrations (version) VALUES (?)").run(migration);
  });
  applyMigration();
}

declare module "express-session" {
  interface SessionData {
    userId?: number;
    companyId?: number;
  }
}

const app = express();
const port = Number(process.env.PORT ?? 3001);
const appUrl = process.env.APP_URL ?? "http://localhost:5173";
const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret || sessionSecret.length < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 characters.");
}

app.disable("x-powered-by");
app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : false);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "100kb" }));
app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && req.path.startsWith("/api/")) {
    const origin = req.get("origin");
    if (origin) {
      let originUrl: URL;
      try { originUrl = new URL(origin); }
      catch {
        res.status(403).json({ error: "Origem não autorizada." });
        return;
      }
      const requestOrigin = `${req.protocol}://${req.get("host")}`;
      if (originUrl.origin !== new URL(appUrl).origin && originUrl.origin !== requestOrigin) {
        res.status(403).json({ error: "Origem não autorizada." });
        return;
      }
    }
  }
  next();
});

class SqliteSessionStore extends session.Store {
  get(sid: string, callback: (error: unknown, value?: session.SessionData | null) => void) {
    try {
      const record = db.prepare("SELECT sess, expires_at FROM sessions WHERE sid = ?").get(sid) as
        | { sess: string; expires_at: number }
        | undefined;
      if (!record) return callback(null, null);
      if (record.expires_at <= Date.now()) {
        db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
        return callback(null, null);
      }
      callback(null, JSON.parse(record.sess) as session.SessionData);
    } catch (error) { callback(error); }
  }

  set(sid: string, value: session.SessionData, callback?: (error?: unknown) => void) {
    try {
      const expiresAt = value.cookie.expires ? new Date(value.cookie.expires).getTime() : Date.now() + (value.cookie.maxAge ?? 43_200_000);
      db.prepare("INSERT INTO sessions (sid, sess, expires_at) VALUES (?, ?, ?) ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expires_at = excluded.expires_at")
        .run(sid, JSON.stringify(value), expiresAt);
      callback?.();
    } catch (error) { callback?.(error); }
  }

  touch(sid: string, value: session.SessionData, callback?: () => void) {
    const expiresAt = value.cookie.expires ? new Date(value.cookie.expires).getTime() : Date.now() + (value.cookie.maxAge ?? 43_200_000);
    db.prepare("UPDATE sessions SET expires_at = ? WHERE sid = ?").run(expiresAt, sid);
    callback?.();
  }

  destroy(sid: string, callback?: (error?: unknown) => void) {
    try {
      db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
      callback?.();
    } catch (error) { callback?.(error); }
  }
}
app.use(
  session({
    store: new SqliteSessionStore(),
    name: "gspro.sid",
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 12,
    },
  }),
);

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const registerSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
});
const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) });

type AuthenticatedRequest = Request & { companyId: number; userId: number };
function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId || !req.session.companyId) {
    res.status(401).json({ error: "Sessão não autenticada." });
    return;
  }
  const user = db.prepare("SELECT id, company_id FROM users WHERE id = ?").get(req.session.userId) as
    | { id: number; company_id: number }
    | undefined;
  if (!user || user.company_id !== req.session.companyId) {
    req.session.destroy(() => undefined);
    res.status(401).json({ error: "Sessão inválida." });
    return;
  }
  Object.assign(req, { userId: user.id, companyId: user.company_id });
  next();
}

function tenant(req: Request): AuthenticatedRequest {
  return req as AuthenticatedRequest;
}

function validate<T>(schema: z.ZodType<T>, value: unknown, res: Response): T | undefined {
  const result = schema.safeParse(value);
  if (!result.success) {
    res.status(400).json({ error: "Dados inválidos.", details: result.error.issues.map((issue) => issue.message) });
    return undefined;
  }
  return result.data;
}

function resourceId(req: Request, res: Response): number | undefined {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: "Identificador inválido." });
    return undefined;
  }
  return id;
}

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.post("/api/auth/register", authLimiter, async (req, res, next) => {
  const input = validate(registerSchema, req.body, res);
  if (!input) return;
  try {
    const passwordHash = await bcrypt.hash(input.password, 12);
    const createAccount = db.transaction(() => {
      const company = db.prepare("INSERT INTO companies (name) VALUES (?)").run(input.companyName);
      const user = db.prepare("INSERT INTO users (company_id, name, email, password_hash) VALUES (?, ?, ?, ?)").run(
        company.lastInsertRowid,
        input.name,
        input.email,
        passwordHash,
      );
      return { companyId: Number(company.lastInsertRowid), userId: Number(user.lastInsertRowid) };
    });
    const account = createAccount();
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = account.userId;
      req.session.companyId = account.companyId;
      res.status(201).json({ user: { id: account.userId, name: input.name, email: input.email }, company: { id: account.companyId, name: input.companyName } });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      res.status(409).json({ error: "Já existe uma conta com este email." });
      return;
    }
    next(error);
  }
});

app.post("/api/auth/login", authLimiter, async (req, res, next) => {
  const input = validate(loginSchema, req.body, res);
  if (!input) return;
  try {
    const user = db.prepare(
      "SELECT users.id, users.company_id, users.name, users.email, users.password_hash, companies.name AS company_name FROM users JOIN companies ON companies.id = users.company_id WHERE users.email = ? COLLATE NOCASE",
    ).get(input.email) as
      | { id: number; company_id: number; name: string; email: string; password_hash: string; company_name: string }
      | undefined;
    if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
      res.status(401).json({ error: "Email ou palavra-passe inválidos." });
      return;
    }
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = user.id;
      req.session.companyId = user.company_id;
      res.json({ user: { id: user.id, name: user.name, email: user.email }, company: { id: user.company_id, name: user.company_name } });
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/logout", requireAuth, (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("gspro.sid", { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" });
    res.status(204).end();
  });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  const auth = tenant(req);
  const result = db.prepare(
    "SELECT users.id, users.name, users.email, companies.id AS company_id, companies.name AS company_name, companies.tax_number, companies.phone, companies.address FROM users JOIN companies ON companies.id = users.company_id WHERE users.id = ? AND companies.id = ?",
  ).get(auth.userId, auth.companyId);
  res.json(result);
});

const clientSchema = z.object({
  name: z.string().trim().min(1).max(160),
  tax_number: z.string().trim().max(20).optional().default(""),
  email: z.string().trim().max(254).email().or(z.literal("")).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  address: z.string().trim().max(500).optional().default(""),
});
const projectSchema = z.object({
  name: z.string().trim().min(1).max(160),
  client_id: z.number().int().positive().nullable().optional(),
  status: z.enum(["Planeada", "Em curso", "Concluída", "Pausada"]).default("Planeada"),
  start_date: z.string().max(10).optional().default(""),
  budget_cents: z.number().int().min(0).max(100_000_000_00).default(0),
  notes: z.string().max(4000).optional().default(""),
});
const quoteSchema = z.object({
  title: z.string().trim().min(1).max(160),
  client_id: z.number().int().positive().nullable().optional(),
  status: z.enum(["Rascunho", "Enviado", "Aceite", "Recusado"]).default("Rascunho"),
  vat_rate: z.number().min(0).max(100).default(23),
  lines: z.array(z.object({
    description: z.string().trim().min(1).max(200),
    quantity: z.number().positive().max(1_000_000),
    unitPrice: z.number().min(0).max(1_000_000),
  })).max(500).default([]),
});
const materialSchema = z.object({
  name: z.string().trim().min(1).max(200),
  category: z.string().trim().max(100).optional().default(""),
  brand: z.string().trim().max(100).optional().default(""),
  reference: z.string().trim().max(100).optional().default(""),
  unit: z.string().trim().max(30).optional().default("un."),
  unit_price_cents: z.number().int().min(0).max(1_000_000_00).default(0),
});

app.get("/api/clients", requireAuth, (req, res) => {
  res.json(db.prepare("SELECT * FROM clients WHERE company_id = ? ORDER BY name").all(tenant(req).companyId));
});
app.post("/api/clients", requireAuth, (req, res) => {
  const input = validate(clientSchema, req.body, res);
  if (!input) return;
  const result = db.prepare("INSERT INTO clients (company_id, name, tax_number, email, phone, address) VALUES (?, ?, ?, ?, ?, ?)").run(
    tenant(req).companyId, input.name, input.tax_number, input.email, input.phone, input.address,
  );
  res.status(201).json(db.prepare("SELECT * FROM clients WHERE id = ? AND company_id = ?").get(result.lastInsertRowid, tenant(req).companyId));
});
app.patch("/api/clients/:id", requireAuth, (req, res) => {
  const input = validate(clientSchema, req.body, res);
  if (!input) return;
  const id = resourceId(req, res);
  if (!id) return;
  const companyId = tenant(req).companyId;
  const result = db.prepare("UPDATE clients SET name = ?, tax_number = ?, email = ?, phone = ?, address = ? WHERE id = ? AND company_id = ?").run(
    input.name, input.tax_number, input.email, input.phone, input.address, id, companyId,
  );
  if (!result.changes) {
    res.status(404).json({ error: "Cliente não encontrado." });
    return;
  }
  res.json(db.prepare("SELECT * FROM clients WHERE id = ? AND company_id = ?").get(id, companyId));
});
app.delete("/api/clients/:id", requireAuth, (req, res) => {
  const id = resourceId(req, res);
  if (!id) return;
  const result = db.prepare("DELETE FROM clients WHERE id = ? AND company_id = ?").run(id, tenant(req).companyId);
  res.status(result.changes ? 204 : 404).end();
});

app.get("/api/projects", requireAuth, (req, res) => {
  res.json(db.prepare("SELECT projects.*, clients.name AS client_name FROM projects LEFT JOIN clients ON clients.id = projects.client_id AND clients.company_id = projects.company_id WHERE projects.company_id = ? ORDER BY projects.created_at DESC").all(tenant(req).companyId));
});
app.post("/api/projects", requireAuth, (req, res) => {
  const input = validate(projectSchema, req.body, res);
  if (!input) return;
  const companyId = tenant(req).companyId;
  if (input.client_id && !db.prepare("SELECT id FROM clients WHERE id = ? AND company_id = ?").get(input.client_id, companyId)) {
    res.status(400).json({ error: "O cliente selecionado não pertence à empresa." });
    return;
  }
  const result = db.prepare("INSERT INTO projects (company_id, client_id, name, status, start_date, budget_cents, notes) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    companyId, input.client_id ?? null, input.name, input.status, input.start_date, input.budget_cents, input.notes,
  );
  res.status(201).json(db.prepare("SELECT * FROM projects WHERE id = ? AND company_id = ?").get(result.lastInsertRowid, companyId));
});
app.patch("/api/projects/:id/status", requireAuth, (req, res) => {
  const input = validate(z.object({ status: projectSchema.shape.status }), req.body, res);
  if (!input) return;
  const id = resourceId(req, res);
  if (!id) return;
  const result = db.prepare("UPDATE projects SET status = ? WHERE id = ? AND company_id = ?").run(input.status, id, tenant(req).companyId);
  res.status(result.changes ? 200 : 404).json(result.changes ? { status: input.status } : { error: "Obra não encontrada." });
});

app.get("/api/quotes", requireAuth, (req, res) => {
  const rows = db.prepare("SELECT quotes.*, clients.name AS client_name FROM quotes LEFT JOIN clients ON clients.id = quotes.client_id AND clients.company_id = quotes.company_id WHERE quotes.company_id = ? ORDER BY quotes.created_at DESC").all(tenant(req).companyId) as Array<Record<string, unknown> & { lines_json: string }>;
  res.json(rows.map(({ lines_json, ...row }) => ({ ...row, lines: JSON.parse(lines_json) })));
});
app.post("/api/quotes", requireAuth, (req, res) => {
  const input = validate(quoteSchema, req.body, res);
  if (!input) return;
  const companyId = tenant(req).companyId;
  if (input.client_id && !db.prepare("SELECT id FROM clients WHERE id = ? AND company_id = ?").get(input.client_id, companyId)) {
    res.status(400).json({ error: "O cliente selecionado não pertence à empresa." });
    return;
  }
  const subtotalCents = input.lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unitPrice * 100), 0);
  const vatCents = Math.round(subtotalCents * input.vat_rate / 100);
  const result = db.prepare("INSERT INTO quotes (company_id, client_id, title, status, vat_rate, lines_json, subtotal_cents, vat_cents, total_cents) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
    companyId, input.client_id ?? null, input.title, input.status, input.vat_rate, JSON.stringify(input.lines), subtotalCents, vatCents, subtotalCents + vatCents,
  );
  res.status(201).json(db.prepare("SELECT * FROM quotes WHERE id = ? AND company_id = ?").get(result.lastInsertRowid, companyId));
});
app.patch("/api/quotes/:id/status", requireAuth, (req, res) => {
  const input = validate(z.object({ status: quoteSchema.shape.status }), req.body, res);
  if (!input) return;
  const id = resourceId(req, res);
  if (!id) return;
  const result = db.prepare("UPDATE quotes SET status = ? WHERE id = ? AND company_id = ?").run(input.status, id, tenant(req).companyId);
  res.status(result.changes ? 200 : 404).json(result.changes ? { status: input.status } : { error: "Orçamento não encontrado." });
});

app.get("/api/materials", requireAuth, (req, res) => {
  res.json(db.prepare("SELECT * FROM materials WHERE company_id = ? ORDER BY name").all(tenant(req).companyId));
});
app.post("/api/materials", requireAuth, (req, res) => {
  const input = validate(materialSchema, req.body, res);
  if (!input) return;
  const companyId = tenant(req).companyId;
  const result = db.prepare("INSERT INTO materials (company_id, name, category, brand, reference, unit, unit_price_cents) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    companyId, input.name, input.category, input.brand, input.reference, input.unit, input.unit_price_cents,
  );
  res.status(201).json(db.prepare("SELECT * FROM materials WHERE id = ? AND company_id = ?").get(result.lastInsertRowid, companyId));
});
app.post("/api/materials/import", requireAuth, (req, res) => {
  const input = validate(z.object({ items: z.array(materialSchema).max(1000) }), req.body, res);
  if (!input) return;
  const insert = db.prepare("INSERT INTO materials (company_id, name, category, brand, reference, unit, unit_price_cents) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const importItems = db.transaction((items: z.infer<typeof materialSchema>[]) => {
    for (const item of items) insert.run(tenant(req).companyId, item.name, item.category, item.brand, item.reference, item.unit, item.unit_price_cents);
  });
  importItems(input.items);
  res.status(201).json({ imported: input.items.length });
});
app.delete("/api/materials/:id", requireAuth, (req, res) => {
  const id = resourceId(req, res);
  if (!id) return;
  const result = db.prepare("DELETE FROM materials WHERE id = ? AND company_id = ?").run(id, tenant(req).companyId);
  res.status(result.changes ? 204 : 404).end();
});

app.get("/api/dashboard", requireAuth, (req, res) => {
  const companyId = tenant(req).companyId;
  const count = (table: string, where = "") => (db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE company_id = ? ${where}`).get(companyId) as { count: number }).count;
  const quoteTotal = (db.prepare("SELECT COALESCE(SUM(total_cents), 0) AS total FROM quotes WHERE company_id = ? AND status = 'Aceite'").get(companyId) as { total: number }).total;
  res.json({
    clients: count("clients"),
    activeProjects: count("projects", "AND status = 'Em curso'"),
    openQuotes: count("quotes", "AND status IN ('Rascunho', 'Enviado')"),
    acceptedQuoteTotalCents: quoteTotal,
  });
});

const staticPath = resolve(here, "../../dist/client");
app.use(express.static(staticPath));
app.get("/{*path}", (_req, res, next) => {
  res.sendFile(resolve(staticPath, "index.html"), (error) => error && next(error));
});
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  if (typeof error === "object" && error !== null && "status" in error && (error.status === 400 || error.status === 413)) {
    res.status(error.status).json({ error: error.status === 413 ? "O pedido excede o limite permitido." : "Pedido inválido." });
    return;
  }
  res.status(500).json({ error: "Ocorreu um erro interno." });
});

app.listen(port, () => console.log(`GS ELECTRIC PRO API disponível em http://localhost:${port}`));
