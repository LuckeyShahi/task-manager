// routes/tasks.js — full CRUD for tasks, scoped to the logged-in user.
// Every mutation also emits a Socket.io event to that user's private room
// so any other open tab/device updates instantly without a page refresh.

const express = require("express");
const db = require("../db/db");
const { requireAuth } = require("../middleware/auth");

// Exported as a function so server.js can hand us the `io` instance.
module.exports = function tasksRouter(io) {
  const router = express.Router();
  router.use(requireAuth);

  const userRoom = (userId) => `user:${userId}`;

  // GET /api/tasks?status=pending&priority=high&search=foo
  router.get("/", (req, res) => {
    const { status, priority, search } = req.query;

    let sql = "SELECT * FROM tasks WHERE user_id = ?";
    const params = [req.user.id];

    if (status) {
      sql += " AND status = ?";
      params.push(status);
    }
    if (priority) {
      sql += " AND priority = ?";
      params.push(priority);
    }
    if (search) {
      sql += " AND (title LIKE ? OR description LIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }
    sql += " ORDER BY created_at DESC";

    const tasks = db.prepare(sql).all(...params);
    res.json({ tasks });
  });

  // GET /api/tasks/:id
  router.get("/:id", (req, res) => {
    const task = db
      .prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user.id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json({ task });
  });

  // POST /api/tasks
  router.post("/", (req, res) => {
    const { title, description = "", status = "pending", priority = "medium", due_date = null } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: "title is required" });
    }

    const info = db
      .prepare(
        `INSERT INTO tasks (user_id, title, description, status, priority, due_date)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(req.user.id, title.trim(), description, status, priority, due_date);

    const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(info.lastInsertRowid);

    io.to(userRoom(req.user.id)).emit("task:created", task);
    res.status(201).json({ task });
  });

  // PUT /api/tasks/:id  (full update)
  router.put("/:id", (req, res) => {
    const existing = db
      .prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user.id);
    if (!existing) return res.status(404).json({ error: "Task not found" });

    const {
      title = existing.title,
      description = existing.description,
      status = existing.status,
      priority = existing.priority,
      due_date = existing.due_date,
    } = req.body;

    db.prepare(
      `UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?,
       updated_at = datetime('now') WHERE id = ? AND user_id = ?`
    ).run(title, description, status, priority, due_date, req.params.id, req.user.id);

    const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(req.params.id);
    io.to(userRoom(req.user.id)).emit("task:updated", task);
    res.json({ task });
  });

  // PATCH /api/tasks/:id/status  (quick status change, e.g. drag between columns)
  router.patch("/:id/status", (req, res) => {
    const { status } = req.body;
    if (!["pending", "in-progress", "completed"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const existing = db
      .prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user.id);
    if (!existing) return res.status(404).json({ error: "Task not found" });

    db.prepare(
      "UPDATE tasks SET status = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?"
    ).run(status, req.params.id, req.user.id);

    const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(req.params.id);
    io.to(userRoom(req.user.id)).emit("task:updated", task);
    res.json({ task });
  });

  // DELETE /api/tasks/:id
  router.delete("/:id", (req, res) => {
    const existing = db
      .prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user.id);
    if (!existing) return res.status(404).json({ error: "Task not found" });

    db.prepare("DELETE FROM tasks WHERE id = ? AND user_id = ?").run(req.params.id, req.user.id);

    io.to(userRoom(req.user.id)).emit("task:deleted", { id: Number(req.params.id) });
    res.json({ success: true });
  });

  return router;
};
