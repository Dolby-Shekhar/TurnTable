// In production Express serves this app, so the API is on the same origin.
export const API_URL = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '')).replace(/\/$/, '');

// Public Khronos sample model, used on first load. If it cannot be fetched the
// viewer falls back to a procedural mesh, so the app never opens empty.
export const DEFAULT_MODEL = {
  url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/main/2.0/DamagedHelmet/glTF-Binary/DamagedHelmet.glb',
  name: 'DamagedHelmet.glb (sample)',
};

export const MAX_UPLOAD_MB = 50;
