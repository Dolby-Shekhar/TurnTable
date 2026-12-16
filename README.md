# Turntable: 3D Product Viewer (MERN + Three.js)

A full-stack 3D product viewer. Load a GLB/GLTF model, orbit around it, tweak the scene, and persist
viewer configurations in MongoDB.

**Live demo:** _add Vercel URL_ &nbsp;|&nbsp; **API:** _add Render URL_/api/health &nbsp;|&nbsp; **Tech doc:** [docs/TECHNICAL_DOCUMENT.pdf](docs/TECHNICAL_DOCUMENT.pdf)

## Features

| Area | What's included |
|---|---|
| 3D viewer | GLTFLoader, OrbitControls (rotate / zoom / pan, with damping), ambient + directional light, auto-framing of any model size |
| UI controls | Local GLB/GLTF upload, background colour picker, wireframe toggle, reset view |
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
client/                      React + Vite
  src/three/ViewerEngine.js  all Three.js code (scene, lights, controls, loader, hotspots)
  src/components/            Viewer3D (React shell), ControlsPanel, AnnotationList, SavedSettings
  src/api/client.js          fetch wrapper for the REST API
server/                      Express + Mongoose
  src/routes/                URL -> controller mapping
  src/controllers/           request handling + zod validation
  src/middleware/            multer upload, central error handler
  src/models/                ViewerSetting schema
  src/utils/                 ApiError, asyncHandler, GLB/GLTF content sniffing
docs/TECHNICAL_DOCUMENT.pdf  architecture, decisions, deployment
```

## Deployment

1. **Database** – create a free MongoDB Atlas cluster, allow network access, copy the connection string.
2. **API on Render** – New > Blueprint (uses `render.yaml`) or Web Service with root dir `server`,
   build `npm install`, start `npm start`. Env vars: `MONGODB_URI`, `CLIENT_ORIGIN=https://<your-vercel-app>`.
3. **Client on Vercel** – import the repo, set root directory `client`, add env var
   `VITE_API_URL=https://<your-render-service>.onrender.com`, deploy.
4. Update `CLIENT_ORIGIN` on Render with the final Vercel URL if it changed, and redeploy.

> **Note on storage:** Render's free tier has an ephemeral disk, so uploaded files disappear on restart/redeploy.
> Attach a persistent disk (set `UPLOAD_DIR` to its mount path) or swap the storage layer for S3 –
> only `middleware/upload.js` and `controllers/modelController.js` need to change.

## Security notes and limitations

- There are no user accounts. The owner token isolates each browser's saved settings; clearing site data loses access to them.
- Anyone can still upload (limited to 10 per minute per IP and `MAX_STORAGE_MB` in total), and uploaded files are readable by anyone who has the URL. Add real authentication before storing private models.
- Records saved before ownership was added have no `owner` and are no longer listed.
- Models must be self-contained glTF 2.0. Meshopt compression works; Draco and KTX2 are not supported.
- `docs/TECHNICAL_DOCUMENT.pdf` describes the earlier version.
