// app.js — application state, rendering, event wiring, and the Socket.io
// real-time connection. No framework/build step: plain DOM APIs, so it's
// easy to trace exactly what happens on each user action.

const state = {
  token: localStorage.getItem("taskflow_token") || null,
  user: JSON.parse(localStorage.getItem("taskflow_user") || "null"),
  tasks: [],
  filters: { search: "", priority: "" },
  socket: null,
};

const el = (id) => document.getElementById(id);

// ---------------- Toast ----------------
let toastTimer;
function showToast(message, isError = false) {
  const toast = el("toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 3000);
}

// ---------------- Auth screen wiring ----------------
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.tab;
    el("login-form").classList.toggle("hidden", tab !== "login");
    el("register-form").classList.toggle("hidden", tab !== "register");
  });
});

el("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  el("login-error").textContent = "";
  try {
    const data = await Api.login(el("login-username").value.trim(), el("login-password").value);
    onAuthSuccess(data);
  } catch (err) {
    el("login-error").textContent = err.message;
  }
});

el("register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  el("register-error").textContent = "";
  try {
    const data = await Api.register(
      el("register-username").value.trim(),
      el("register-email").value.trim(),
      el("register-password").value
    );
    onAuthSuccess(data);
  } catch (err) {
    el("register-error").textContent = err.message;
  }
});

el("logout-btn").addEventListener("click", () => {
  localStorage.removeItem("taskflow_token");
  localStorage.removeItem("taskflow_user");
  state.token = null;
  state.user = null;
  if (state.socket) state.socket.disconnect();
  el("app-screen").classList.add("hidden");
  el("auth-screen").classList.remove("hidden");
});

function onAuthSuccess({ token, user }) {
  state.token = token;
  state.user = user;
  localStorage.setItem("taskflow_token", token);
  localStorage.setItem("taskflow_user", JSON.stringify(user));
  enterApp();
}

// ---------------- Entering the app ----------------
async function enterApp() {
  el("auth-screen").classList.add("hidden");
  el("app-screen").classList.remove("hidden");
  el("current-username").textContent = state.user.username;

  connectSocket();
  await refreshTasks();
}

function connectSocket() {
  if (state.socket) state.socket.disconnect();

  state.socket = io({ auth: { token: state.token } });

  state.socket.on("connect", () => el("connection-dot").classList.add("online"));
  state.socket.on("disconnect", () => el("connection-dot").classList.remove("online"));

  // Real-time sync: merge incoming events into local state and re-render.
  state.socket.on("task:created", (task) => {
    if (!state.tasks.some((t) => t.id === task.id)) {
      state.tasks.unshift(task);
      renderBoard();
    }
  });
  state.socket.on("task:updated", (task) => {
    const idx = state.tasks.findIndex((t) => t.id === task.id);
    if (idx >= 0) state.tasks[idx] = task;
    else state.tasks.unshift(task);
    renderBoard();
  });
  state.socket.on("task:deleted", ({ id }) => {
    state.tasks = state.tasks.filter((t) => t.id !== id);
    renderBoard();
  });
}

async function refreshTasks() {
  try {
    const { tasks } = await Api.listTasks();
    state.tasks = tasks;
    renderBoard();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ---------------- Rendering ----------------
function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function isOverdue(task) {
  if (!task.due_date || task.status === "completed") return false;
  return new Date(task.due_date + "T23:59:59") < new Date();
}

function taskCard(task) {
  const card = document.createElement("div");
  card.className = `task-card priority-${task.priority}`;
  card.dataset.id = task.id;

  const dueHtml = task.due_date
    ? `<span class="due-date ${isOverdue(task) ? "overdue" : ""}">${isOverdue(task) ? "Overdue " : "Due "}${formatDate(task.due_date)}</span>`
    : "<span></span>";

  card.innerHTML = `
    <div class="task-card-title"></div>
    <div class="task-card-desc"></div>
    <div class="task-card-meta">
      <span class="badge priority-${task.priority}">${task.priority}</span>
      ${dueHtml}
    </div>
  `;
  card.querySelector(".task-card-title").textContent = task.title;
  card.querySelector(".task-card-desc").textContent = task.description || "";
  if (!task.description) card.querySelector(".task-card-desc").style.display = "none";

  card.addEventListener("click", () => openModal(task));
  return card;
}

function applyFilters(tasks) {
  const { search, priority } = state.filters;
  return tasks.filter((t) => {
    const matchesSearch =
      !search ||
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      (t.description || "").toLowerCase().includes(search.toLowerCase());
    const matchesPriority = !priority || t.priority === priority;
    return matchesSearch && matchesPriority;
  });
}

function renderBoard() {
  const statuses = ["pending", "in-progress", "completed"];
  const filtered = applyFilters(state.tasks);

  statuses.forEach((status) => {
    const columnBody = el(`col-${status}`);
    columnBody.innerHTML = "";
    const tasksForStatus = filtered.filter((t) => t.status === status);

    el(`count-${status}`).textContent = tasksForStatus.length;

    if (tasksForStatus.length === 0) {
      const hint = document.createElement("div");
      hint.className = "empty-hint";
      hint.textContent = "No tasks here";
      columnBody.appendChild(hint);
    } else {
      tasksForStatus.forEach((t) => columnBody.appendChild(taskCard(t)));
    }
  });
}

// ---------------- Filters toolbar ----------------
el("search-input").addEventListener("input", (e) => {
  state.filters.search = e.target.value;
  renderBoard();
});
el("filter-priority").addEventListener("change", (e) => {
  state.filters.priority = e.target.value;
  renderBoard();
});

// ---------------- Task modal ----------------
function openModal(task = null) {
  el("modal-title").textContent = task ? "Edit Task" : "New Task";
  el("task-id").value = task ? task.id : "";
  el("task-title").value = task ? task.title : "";
  el("task-description").value = task ? task.description || "" : "";
  el("task-status").value = task ? task.status : "pending";
  el("task-priority").value = task ? task.priority : "medium";
  el("task-due-date").value = task ? task.due_date || "" : "";
  el("delete-task-btn").classList.toggle("hidden", !task);
  el("task-modal").classList.remove("hidden");
  el("task-title").focus();
}

function closeModal() {
  el("task-modal").classList.add("hidden");
}

el("new-task-btn").addEventListener("click", () => openModal());
el("cancel-modal-btn").addEventListener("click", closeModal);
el("task-modal").addEventListener("click", (e) => {
  if (e.target.id === "task-modal") closeModal();
});

el("task-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = el("task-id").value;
  const payload = {
    title: el("task-title").value.trim(),
    description: el("task-description").value.trim(),
    status: el("task-status").value,
    priority: el("task-priority").value,
    due_date: el("task-due-date").value || null,
  };
  if (!payload.title) return;

  try {
    if (id) {
      const { task } = await Api.updateTask(id, payload);
      const idx = state.tasks.findIndex((t) => t.id === task.id);
      if (idx >= 0) state.tasks[idx] = task;
      showToast("Task updated");
    } else {
      const { task } = await Api.createTask(payload);
      state.tasks.unshift(task);
      showToast("Task created");
    }
    renderBoard();
    closeModal();
  } catch (err) {
    showToast(err.message, true);
  }
});

el("delete-task-btn").addEventListener("click", async () => {
  const id = el("task-id").value;
  if (!id || !confirm("Delete this task?")) return;
  try {
    await Api.deleteTask(id);
    state.tasks = state.tasks.filter((t) => t.id !== Number(id));
    renderBoard();
    closeModal();
    showToast("Task deleted");
  } catch (err) {
    showToast(err.message, true);
  }
});

// ---------------- Boot ----------------
(function boot() {
  if (state.token && state.user) {
    enterApp();
  }
})();
