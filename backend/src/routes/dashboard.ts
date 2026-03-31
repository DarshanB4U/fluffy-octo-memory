import { Router } from "express";
import {
  createDashboardSchema,
  addWidgetSchema,
  updateWidgetSchema,
} from "../lib/schema.js";
import { prisma } from "../db.js";

const dashboardRouter = Router();

// ── List dashboards for the authenticated user ────────────────────────────────

dashboardRouter.get("/", async (req, res) => {
  try {
    const dashboards = await prisma.dashboard.findMany({
      where: { userId: req.userId },
      include: { widgets: { orderBy: { position: "asc" } } },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({ success: true, data: dashboards, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch dashboards";
    return res.status(500).json({ success: false, data: null, error: message });
  }
});

// ── Get a single dashboard (authenticated) ────────────────────────────────────

dashboardRouter.get("/:id", async (req, res) => {
  try {
    const dashboard = await prisma.dashboard.findFirst({
      where: { id: req.params.id, userId: req.userId },
      include: { widgets: { orderBy: { position: "asc" } } },
    });

    if (!dashboard) {
      return res.status(404).json({ success: false, data: null, error: "Dashboard not found" });
    }

    return res.status(200).json({ success: true, data: dashboard, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch dashboard";
    return res.status(500).json({ success: false, data: null, error: message });
  }
});

// ── Create a dashboard ────────────────────────────────────────────────────────

dashboardRouter.post("/", async (req, res) => {
  const parsed = createDashboardSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      data: null,
      error: parsed.error.issues[0]?.message ?? "Invalid request body",
    });
  }

  try {
    const dashboard = await prisma.dashboard.create({
      data: { title: parsed.data.title, userId: req.userId },
    });

    return res.status(201).json({ success: true, data: dashboard, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create dashboard";
    return res.status(500).json({ success: false, data: null, error: message });
  }
});

// ── Delete a dashboard ────────────────────────────────────────────────────────

dashboardRouter.delete("/:id", async (req, res) => {
  try {
    const existing = await prisma.dashboard.findFirst({
      where: { id: req.params.id, userId: req.userId },
    });

    if (!existing) {
      return res.status(404).json({ success: false, data: null, error: "Dashboard not found" });
    }

    await prisma.dashboard.delete({ where: { id: req.params.id } });

    return res.status(200).json({ success: true, data: null, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete dashboard";
    return res.status(500).json({ success: false, data: null, error: message });
  }
});

// ── Add a widget to a dashboard ───────────────────────────────────────────────

dashboardRouter.post("/widget", async (req, res) => {
  const parsed = addWidgetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      data: null,
      error: parsed.error.issues[0]?.message ?? "Invalid request body",
    });
  }

  const { dashboardId, question, sql, chartType, chartHint, resultData, position } =
    parsed.data;

  try {
    // Ensure the dashboard belongs to this user
    const dashboard = await prisma.dashboard.findFirst({
      where: { id: dashboardId, userId: req.userId },
    });

    if (!dashboard) {
      return res.status(404).json({ success: false, data: null, error: "Dashboard not found" });
    }

    const widget = await prisma.widget.create({
      data: {
        dashboardId,
        question,
        sql,
        chartType,
        chartHint,
        resultData: resultData as object,
        position,
      },
    });

    return res.status(201).json({ success: true, data: widget, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to add widget";
    return res.status(500).json({ success: false, data: null, error: message });
  }
});

// ── Update widget chart type ──────────────────────────────────────────────────

dashboardRouter.patch("/widget/:widgetId", async (req, res) => {
  const parsed = updateWidgetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      data: null,
      error: parsed.error.issues[0]?.message ?? "Invalid request body",
    });
  }

  try {
    // Verify ownership via dashboard
    const widget = await prisma.widget.findFirst({
      where: { id: req.params.widgetId },
      include: { dashboard: true },
    });

    if (!widget || widget.dashboard.userId !== req.userId) {
      return res.status(404).json({ success: false, data: null, error: "Widget not found" });
    }

    const updated = await prisma.widget.update({
      where: { id: req.params.widgetId },
      data: { chartType: parsed.data.chartType },
    });

    return res.status(200).json({ success: true, data: updated, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update widget";
    return res.status(500).json({ success: false, data: null, error: message });
  }
});

// ── Delete a widget ───────────────────────────────────────────────────────────

dashboardRouter.delete("/widget/:widgetId", async (req, res) => {
  try {
    const widget = await prisma.widget.findFirst({
      where: { id: req.params.widgetId },
      include: { dashboard: true },
    });

    if (!widget || widget.dashboard.userId !== req.userId) {
      return res.status(404).json({ success: false, data: null, error: "Widget not found" });
    }

    await prisma.widget.delete({ where: { id: req.params.widgetId } });

    return res.status(200).json({ success: true, data: null, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete widget";
    return res.status(500).json({ success: false, data: null, error: message });
  }
});

export default dashboardRouter;

// ── Public share router (no auth) ─────────────────────────────────────────────

export const publicDashboardRouter = Router();

publicDashboardRouter.get("/:id", async (req, res) => {
  try {
    const dashboard = await prisma.dashboard.findUnique({
      where: { id: req.params.id },
      include: { widgets: { orderBy: { position: "asc" } } },
    });

    if (!dashboard) {
      return res.status(404).json({ success: false, data: null, error: "Dashboard not found" });
    }

    return res.status(200).json({ success: true, data: dashboard, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch dashboard";
    return res.status(500).json({ success: false, data: null, error: message });
  }
});
