import z from "zod";

// ── Auth ──────────────────────────────────────────────────────────────────────

export const signupSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const loginSchema = z.object({
  email: z.email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

// ── Connect ───────────────────────────────────────────────────────────────────

export const connectSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("demo") }),
  z.object({
    mode: z.literal("custom"),
    connectionString: z.string().min(1, "Connection string is required"),
  }),
]);

export type ConnectInput = z.infer<typeof connectSchema>;

// ── Query ─────────────────────────────────────────────────────────────────────

const conversationTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});

const dbConfigSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("demo") }),
  z.object({
    mode: z.literal("custom"),
    connectionString: z.string().min(1),
  }),
]);

export const querySchema = z.object({
  question: z.string().min(1, "Question is required"),
  history: z.array(conversationTurnSchema).default([]),
  dbConfig: dbConfigSchema,
});

export type QueryInput = z.infer<typeof querySchema>;

// ── Dashboard ─────────────────────────────────────────────────────────────────

export const createDashboardSchema = z.object({
  title: z.string().min(1, "Title is required"),
});

export const addWidgetSchema = z.object({
  dashboardId: z.string(),
  question: z.string().min(1),
  sql: z.string().min(1),
  chartType: z.string().min(1),
  chartHint: z.string(),
  resultData: z.record(z.string(), z.unknown()),
  position: z.number().int().default(0),
});

export const updateWidgetSchema = z.object({
  chartType: z.string().min(1),
});

export type CreateDashboardInput = z.infer<typeof createDashboardSchema>;
export type AddWidgetInput = z.infer<typeof addWidgetSchema>;
export type UpdateWidgetInput = z.infer<typeof updateWidgetSchema>;
