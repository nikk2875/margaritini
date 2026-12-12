# Margaritini

Margaritini is a visual workspace for turning ideas into an actionable project plan.

Use it to create primary goals, break them into nested actions and tasks, connect related work, and produce a clear written plan when you are ready to share it.

## What you can do

- Create primary goals and up to three nested levels of actions. First-level actions are light pink, second-level actions light yellow, and third-level actions light green.
- Add descriptions and tasks to actions at every level.
- Add, edit, complete, reorder, and style action tasks.
- Draw dependencies between siblings in either direction, or from an action to one of its ancestors. Cycles are not allowed.
- Keep multiple projects, rename them, delete them, and switch between them.
- Export a project to a JSON file and load it again later.
- Open a nested project plan and export it as Markdown.

## Install

Install the required tools before starting:

- Node.js 22 or later
- [uv](https://docs.astral.sh/uv/) — optional; only needed to create the
  Python environment (see [Without uv](#without-uv) to skip it entirely)

Install the web-app packages once:

```bash
cd frontend
npm install
cd ..
```

### With uv (recommended)

Create the Python environment once:

```bash
uv sync --all-groups
```

### Without uv

Python 3.13 or later and its bundled `pip` are enough. The runtime
dependencies are installed directly — the project has no build system, so
there is nothing to install with `pip install -e .`:

```bash
python3 -m venv .venv
.venv/bin/pip install "alembic>=1.18.5" "fastapi>=0.141.1" \
    "pydantic-settings>=2.14.2" "sqlalchemy>=2.0.51" "uvicorn[standard]>=0.52.0"
# optional tools for the tests and checks:
.venv/bin/pip install pytest httpx mypy ruff
```

A `.venv` copied from another machine works too. If its Python link points to
a path that does not exist locally, re-link it without losing the installed
packages:

```bash
python3 -m venv .venv --upgrade
```

## Start the app

**Upgrade warning:** Upgrading a database from the earlier secondary-goal format
deletes its existing projects. Back up the SQLite database before starting if you
need the old data. The reset is irreversible. Old or unversioned project JSON
exports cannot be imported into this version. Databases already upgraded to the
new action hierarchy are not reset on subsequent starts.

From the project folder, run either launcher:

```bash
./run_app.sh        # uses uv
./run_app_venv.sh   # uses the existing .venv; uv is not required
```

Then open [http://localhost:6002](http://localhost:6002).

Use the purple **Quit** button in the app or press `Ctrl+C` in the terminal to
stop both services. Quit asks for confirmation because unsaved edits will be
lost. The browser tab stays open and can be closed manually. **Quit** is
available when the app was started with either launcher; restart an already
running app with a launcher to enable it.

## Security and data

Margaritini is a single-user tool that runs on your own machine.

- The web application and the API listen on loopback (`127.0.0.1`) only, and the
  API accepts requests from the local web application origin. There is no user
  account or password.
- Everything is stored in an unencrypted local SQLite file inside `backend/`.
  Back it up (or use **Export project**) like any other local document.
- Treat project JSON files as untrusted: only load files you created or trust.
  Imported files are size-limited and validated before anything is stored.

Optional environment variables (see `.env.example`):

- `MARGARITINI_DATABASE_URL` – database location used by the app and migrations.
- `MARGARITINI_API_TOKEN` – require a shared secret on every API request; set
  `VITE_API_TOKEN` for the web application to match.
- `MARGARITINI_CORS_ORIGINS`, `MARGARITINI_ALLOWED_HOSTS`,
  `MARGARITINI_MAX_REQUEST_BYTES` – tighten or adapt the network defaults.

## Basic workflow

1. Create or select a project in the header.
2. Add a primary goal.
3. Select it to add actions, then select actions to add up to two further levels.
4. Edit a title and press `Enter` or move focus away to save it. Edit a
   description and select **Save description**. To add a task to an action,
   type it in the task field and press `Enter`; choose a task-list style as needed.
5. Drag items onto the canvas and draw connections where work depends on other work.
6. Use **Print plan** to review the nested plan or export it as Markdown.
7. Use **Export project** to save a portable copy, or **Load project** to bring one back into the app.

Error messages clear on the next click or keypress; a later error is shown again.
