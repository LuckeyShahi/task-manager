// api.js — thin wrapper around fetch() for talking to our REST API.
// Keeping all network calls in one place makes app.js easier to read.

const API_BASE = "/api";

function getToken() {
  return localStorage.getItem("taskflow_token");
}

async function apiRequest(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

const Api = {
  register: (username, email, password) =>
    apiRequest("/auth/register", { method: "POST", body: { username, email, password }, auth: false }),

  login: (username, password) =>
    apiRequest("/auth/login", { method: "POST", body: { username, password }, auth: false }),

  me: () => apiRequest("/auth/me"),

  listTasks: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    const suffix = qs.toString() ? `?${qs}` : "";
    return apiRequest(`/tasks${suffix}`);
  },

  createTask: (task) => apiRequest("/tasks", { method: "POST", body: task }),

  updateTask: (id, task) => apiRequest(`/tasks/${id}`, { method: "PUT", body: task }),

  setTaskStatus: (id, status) => apiRequest(`/tasks/${id}/status`, { method: "PATCH", body: { status } }),

  deleteTask: (id) => apiRequest(`/tasks/${id}`, { method: "DELETE" }),
};
