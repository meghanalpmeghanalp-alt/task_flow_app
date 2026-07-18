# Boardwalk — Collaborative Project Management Tool

A full-stack Trello/Asana-style project management app. Create projects, invite teammates,
organize tasks on a drag-and-drop kanban board, comment on tasks, and get real-time
notifications — all over a live WebSocket connection.

## Features

- **Auth system** — register/login with JWT, hashed passwords (bcrypt)
- **Projects** — create projects, invite members by email, owner/member roles
- **Task boards** — kanban board (To Do / In Progress / Done) with drag-and-drop
- **Tasks** — title, description, priority, due date, assignee
- **Comments** — threaded discussion on every task
- **Real-time updates (Socket.io)** — task creation/moves/deletes, new comments, and
  member changes broadcast live to everyone viewing the same project board
- **Notifications** — in-app notification bell, pushed instantly via WebSocket when
  you're assigned a task, someone comments on your task, your task's status changes,
  or you're added to a project

## Tech stack

- **Backend:** Node.js, Express 5, Sequelize + SQLite (zero external DB setup),
  JWT auth, bcryptjs, Socket.io
- **Frontend:** React 19 + Vite, React Router, Axios, Socket.io-client — plain CSS
  (no framework), custom design system

## Project structure

```
taskflow-app/
├── backend/
│   ├── config/db.js          # Sequelize + SQLite connection
│   ├── models/                # User, Project, ProjectMember, Task, Comment, Notification
│   ├── middleware/             # JWT auth guard, project-membership guard
│   ├── routes/                 # auth, users, projects, tasks, comments, notifications
│   ├── utils/                  # JWT helpers, notification service, demo data seeder
│   ├── socket.js               # Socket.io auth + room management
│   └── server.js               # App entrypoint
└── frontend/
    └── src/
        ├── api/axios.js        # Axios instance with JWT interceptor
        ├── context/             # Auth, Socket, Toast providers
        ├── components/          # Sidebar, Modal, TaskCard, NotificationBell, etc.
        └── pages/                # Login, Register, Dashboard, ProjectBoard
```

## Getting started

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env    # already pre-filled with working defaults for local dev
npm start                # or: npm run dev  (auto-restart on changes)
```

The API runs at `http://localhost:5000`. A SQLite file (`database.sqlite`) is created
automatically on first run — no database server to install or configure.

**Optional — load demo data** (3 users, 1 project, 5 tasks, a comment):

```bash
npm run seed
```
Demo logins (password `password123`): `alice@demo.com`, `bob@demo.com`, `carla@demo.com`.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env    # already pre-filled to point at localhost:5000
npm run dev
```

Open `http://localhost:5173` in your browser.

### 3. Try the real-time features

Open the app in two different browsers (or one normal + one incognito window), log in
as two different users who are members of the same project, and:
- Drag a task to a different column in one window — it moves instantly in the other.
- Add a comment in one window — it appears live in the other.
- Assign a task to the other user — they get a live notification via the bell icon.

## API overview

All routes are prefixed with `/api` and (except register/login) require
`Authorization: Bearer <token>`.

| Method | Route | Description |
|---|---|---|
| POST | `/auth/register` | Create an account |
| POST | `/auth/login` | Log in |
| GET | `/auth/me` | Current user |
| GET | `/users/search?q=` | Search users by name/email |
| GET/POST | `/projects` | List / create projects |
| GET/PUT/DELETE | `/projects/:id` | Project detail / update / delete |
| POST | `/projects/:id/members` | Invite a member by email |
| DELETE | `/projects/:id/members/:userId` | Remove a member |
| GET/POST | `/projects/:projectId/tasks` | List / create tasks in a project |
| GET/PUT/DELETE | `/tasks/:id` | Task detail / update / delete |
| GET/POST | `/tasks/:taskId/comments` | List / add comments on a task |
| DELETE | `/comments/:id` | Delete your own comment |
| GET | `/notifications` | List your notifications |
| PUT | `/notifications/:id/read` | Mark one as read |
| PUT | `/notifications/read-all` | Mark all as read |

### WebSocket events (Socket.io)

Client connects with `io(SOCKET_URL, { auth: { token } })`, then:
- emits `project:join` / `project:leave` with a project id to subscribe to that board
- listens for: `task:created`, `task:updated`, `task:status_changed`, `task:deleted`,
  `comment:new`, `comment:deleted`, `project:member_added`, `project:member_removed`,
  `notification:new`

## Notes on the SQLite choice

SQLite was used so the project runs immediately with no external services. To switch
to Postgres or MySQL for production, edit `backend/config/db.js` to use
`dialect: 'postgres'` (or `'mysql'`) with your connection details — every model and
route stays the same since they're written against Sequelize, not the raw driver.

## Security notes for production

- Change `JWT_SECRET` in `.env` to a long random value
- Set `CLIENT_URL` to your deployed frontend origin (used for CORS and Socket.io)
- Put the app behind HTTPS and consider rate-limiting the auth routes
