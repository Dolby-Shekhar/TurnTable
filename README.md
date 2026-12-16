# Turntable: 3D Product Viewer (MERN + Three.js)

A full-stack 3D product viewer. Load a GLB/GLTF model, orbit around it, tweak the scene, and persist
viewer configurations in MongoDB.

**Live demo:** _add Render URL_ &nbsp;|&nbsp; **Tech doc:** [docs/TECHNICAL_DOCUMENT.pdf](docs/TECHNICAL_DOCUMENT.pdf)

## Features

| Area | What's included |
|---|---|
| 3D viewer | GLTFLoader, OrbitControls (rotate / zoom / pan, with damping), ambient + directional light, auto-framing of any model size |
| UI controls | Local GLB/GLTF upload, backdrop picker, wireframe toggle, camera views, turntable platform, animated 3D interface |
| Backend | `POST` upload (disk storage, returns URL), `POST` save settings, `GET` fetch settings |
| Bonus | Environment (IBL) lighting, material tint override, double-click hotspots/annotations (saved with the config) |

## Quick start

Prerequisites: Node 20.19+, a MongoDB instance (local or Atlas).

```bash
# 1. API
cd server
cp .env.example .env        # set MONGODB_URI
npm install
npm run dev                 # http://localhost:5000

# 2. Client (new terminal)
cd client
cp .env.example .env        # VITE_API_URL=http://localhost:5000
npm install
npm run dev                 # http://localhost:5173
```

## API reference

Base path `/api`. Uploads and all `/settings` routes need an `X-Owner-Token` header (32–128 characters of `A-Z a-z 0-9 _ -`); settings are visible only to the token that saved them. Errors always look like `{ "error": { "message": "...", "details": {...} } }`.

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Liveness + DB state |
| POST | `/models/upload` | `multipart/form-data`, field `model` (.glb/.gltf, max 50 MB). `201` → `{ data: { url, filename, originalName, size } }` |
| POST | `/settings` | JSON `{ backgroundColor: "#RRGGBB", wireframe: boolean, environment?, tintColor?, modelUrl?, modelName?, annotations? }`. Server stamps `timestamp`. `201` → `{ data }` |
| GET | `/settings?limit=20&page=1` | Saved configs, newest first → `{ data: [...], meta: { total, page, limit } }` |
| GET | `/settings/latest` | Most recent config (`404` if none) |
| GET | `/settings/:id` | One config |
| DELETE | `/settings/:id` | Remove a config (`204`) |
| GET | `/uploads/<file>` | Static access to uploaded models |

```bash
TOKEN=$(openssl rand -hex 32)
curl -H "X-Owner-Token: $TOKEN" -F "model=@./chair.glb" http://localhost:5000/api/models/upload
curl -H "X-Owner-Token: $TOKEN" -H 'Content-Type: application/json' http://localhost:5000/api/settings \
     -d '{"backgroundColor":"#202030","wireframe":false}'
```

Tests: `cd server && npm test`. Set `MONGODB_URI_TEST` to a **disposable** database (it is dropped) to include the database tests.

## Project structure

```
client/                    React + Vite
  src/App.jsx              page state and actions
  src/components/layout/   TopBar
  src/components/viewer/   Stage (overlays), Viewer3D (React shell for the engine)
  src/components/panels/   UploadButton, SceneControls, AnnotationList, SavedSettings
  src/hooks/               useToast, useSavedSettings
  src/three/               ViewerEngine (scene, camera, loading, hotspots), turntable
  src/api/client.js        fetch wrapper for the REST API
  src/styles/              one stylesheet per area; index.css sets the order
server/                    Express + Mongoose
  src/routes/              URL to controller mapping
  src/controllers/         request handling and validation
  src/middleware/          owner token, upload, error handler
  src/models/              ViewerSetting schema
  src/utils/               ApiError, public URL, model file checks
  test/                    API tests
docs/TECHNICAL_DOCUMENT.pdf
render.yaml                Render Blueprint
package.json               build and start for the single service
```

## Deployment (one Render web service)

Express serves the built React app and the API from the same URL.

1. Create a free MongoDB Atlas cluster, add a database user, allow network access from `0.0.0.0/0` (Render free services have no fixed IP, so use a strong password) and copy the connection string.
2. Push this folder to a GitHub repository (the `render.yaml` must be at the repository root).
3. In Render choose **New > Blueprint**, pick the repository and paste `MONGODB_URI` when asked.
   For a manual Web Service instead: leave Root Directory empty, build `npm run build`, start `npm start`,
   and set `MONGODB_URI`, `NODE_ENV=production`, `NODE_VERSION=22`.
4. Open the service URL. `/api/health` should report `"db": "connected"`.

With a custom domain, set `PUBLIC_BASE_URL=https://your.domain` and use that domain to open the app.

> **Storage:** Render's free tier has an ephemeral disk, so uploaded models disappear on restart or redeploy.
> Attach a persistent disk and set `UPLOAD_DIR` to its mount path to keep them.

To try the production build locally: `npm run build && npm start` (with `MONGODB_URI` in `server/.env`), then open http://localhost:5000.

## Security notes and limitations

- There are no user accounts. The owner token isolates each browser's saved settings; clearing site data loses access to them.
- Anyone can still upload (limited to 10 per minute per IP and `MAX_STORAGE_MB` in total), and uploaded files are readable by anyone who has the URL. Add real authentication before storing private models.
- Records saved before ownership was added have no `owner` and are no longer listed.
- Models must be self-contained glTF 2.0. Meshopt compression works; Draco and KTX2 are not supported.
- `docs/TECHNICAL_DOCUMENT.pdf` describes the earlier version.
