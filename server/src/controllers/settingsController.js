import mongoose from 'mongoose';
import { z } from 'zod';
import { ViewerSetting } from '../models/ViewerSetting.js';
import { ApiError } from '../utils/ApiError.js';
import { publicBase } from '../utils/publicBase.js';

export const SAMPLE_MODEL_URL =
  'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/main/2.0/DamagedHelmet/glTF-Binary/DamagedHelmet.glb';
const UPLOAD_NAME = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(glb|gltf)$/;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a #RRGGBB colour');
const coord = z.number().min(-1e7).max(1e7);

const createSchema = z.strictObject({
  backgroundColor: hex,
  wireframe: z.boolean(),
  environment: z.boolean().optional(),
  tintColor: hex.nullable().optional(),
  modelUrl: z.string().max(500).nullable().optional(),
  modelName: z.string().max(200).nullable().optional(),
  annotations: z
    .array(z.strictObject({ label: z.string().trim().min(1).max(80), position: z.tuple([coord, coord, coord]) }))
    .max(50)
    .optional(),
});

/** Only our own uploads or the bundled sample may be persisted as a model URL. */
function isAllowedModelUrl(url, base) {
  if (url === SAMPLE_MODEL_URL) return true;
  const prefix = `${base}/uploads/`;
  return url.startsWith(prefix) && UPLOAD_NAME.test(url.slice(prefix.length));
}

const clamp = (value, fallback, max) => Math.min(Math.max(Number.parseInt(value, 10) || fallback, 1), max);
const PUBLIC_FIELDS = '-owner';

function requireId(id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid id');
  return id;
}

export async function createSetting(req, res) {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, 'Validation failed', z.flattenError(parsed.error).fieldErrors);
  const { modelUrl } = parsed.data;
  if (modelUrl && !isAllowedModelUrl(modelUrl, publicBase(req))) {
    throw new ApiError(400, 'Validation failed', { modelUrl: ['must be an uploaded model'] });
  }
  // owner and timestamp are always assigned by the server, never trusted from the client
  const doc = await ViewerSetting.create({ ...parsed.data, owner: req.owner, timestamp: new Date() });
  const { owner, ...data } = doc.toObject();
  res.status(201).json({ data });
}

export async function listSettings(req, res) {
  const limit = clamp(req.query.limit, 20, 100);
  const page = clamp(req.query.page, 1, 1000);
  const filter = { owner: req.owner };
  const [data, total] = await Promise.all([
    ViewerSetting.find(filter).select(PUBLIC_FIELDS).sort({ timestamp: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ViewerSetting.countDocuments(filter),
  ]);
  res.json({ data, meta: { total, page, limit } });
}

export async function getLatestSetting(req, res) {
  const doc = await ViewerSetting.findOne({ owner: req.owner }).select(PUBLIC_FIELDS).sort({ timestamp: -1 }).lean();
  if (!doc) throw new ApiError(404, 'No saved settings yet');
  res.json({ data: doc });
}

export async function getSetting(req, res) {
  const _id = requireId(req.params.id);
  const doc = await ViewerSetting.findOne({ _id, owner: req.owner }).select(PUBLIC_FIELDS).lean();
  if (!doc) throw new ApiError(404, 'Setting not found');
  res.json({ data: doc });
}

export async function deleteSetting(req, res) {
  const _id = requireId(req.params.id);
  const doc = await ViewerSetting.findOneAndDelete({ _id, owner: req.owner });
  if (!doc) throw new ApiError(404, 'Setting not found');
  res.status(204).end();
}
