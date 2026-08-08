# TaskFlow — Task Management App

A full-stack task manager built for learning the core pieces of a real
web app: authentication, a REST API, a relational database, real-time
updates, and a responsive UI. No frameworks or build tools on the
frontend, so every line of code is easy to trace and explain.

## Stack

| Layer | Technology | Why |
|---|---|---|
| Backend | Node.js + Express | Minimal, widely-used REST framework |
| Database | SQLite (`better-sqlite3`) | Zero setup — one file, no server to install |
| Auth | JWT + bcrypt | Industry-standard stateless auth |
| Real-time | Socket.io | Push task changes to open tabs/devices instantly |
| Frontend | Vanilla HTML/CSS/JS | No build step — see exactly what runs in the browser |

## Project structure

```
task-manager/
├── backend/
│   ├── server.js          # Entry point: Express + Socket.io setup
│   ├── db/
│   │   └── db.js          # SQLite connection + schema (users, tasks)
│   ├── middleware/
│   │   └── auth.js        # JWT verification middleware
│   ├── routes/
│   │   ├── auth.js        # /api/auth/register, /login, /me
│   │   └── tasks.js       # /api/tasks CRUD (all routes protected)
│   ├── .env.example       # Copy to .env before running
│   └── package.json
└── frontend/
    ├── index.html          # Auth screen + Kanban-style task board
    ├── css/styles.css      # Responsive styling (mobile → desktop)
    └── js/
        ├── api.js          # fetch() wrapper for the REST API
        └── app.js          # App state, rendering, Socket.io client
```

## How it works

**Authentication.** On register/login, the backend hashes/verifies the
password with bcrypt and returns a JWT. The frontend stores that token
in `localStorage` and sends it as `Authorization: Bearer <token>` on
every API call. `middleware/auth.js` verifies the token on every
protected route and attaches `req.user` so handlers know whose data
they're touching.

**CRUD.** `routes/tasks.js` exposes `GET/POST/PUT/PATCH/DELETE
/api/tasks`, all scoped to `req.user.id` — one user can never read or
modify another user's tasks (enforced in every SQL query, not just the
UI).

**Real-time.** The same JWT is used to authenticate the Socket.io
connection (`server.js`, the `io.use(...)` middleware). Each socket
joins a private room `user:<id>`. Whenever a task is created, updated,
or deleted, the route handler emits an event into that room, so every
open tab/device for that user updates immediately without polling.

**Responsive design.** The board is a 3-column CSS grid (`.board`) on
desktop that collapses to a single stacked column under 860px
(`css/styles.css`, media queries). Try resizing your browser or
opening it on a phone.

## Running it locally

```bash
cd backend
cp .env.example .env      # adjust JWT_SECRET if you like
npm install
npm start
```

Then open **http://localhost:4000** — the backend serves the frontend
directly, so there's nothing else to start. Create an account, add
some tasks, and open the same URL in a second tab to watch real-time
sync in action.

## Suggested ways to extend this (good next steps for the internship)

- Add task due-date reminders (email or browser notification)
- Add drag-and-drop between columns (update via the existing
  `PATCH /api/tasks/:id/status` endpoint)
- Add pagination or infinite scroll once task lists get large
- Add role-based access (e.g. shared/team tasks, not just per-user)
- Swap SQLite for Postgres when you're ready to deploy (the SQL in
  `db.js` and the route handlers is close to standard SQL already)
- Write automated tests (Jest + supertest for the API is a natural fit)
- Add password reset / email verification flows
