import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { publicBase } from '../utils/publicBase.js';
import { verifyModelFile } from '../utils/verifyModelFile.js';

async function storedBytes() {
  const names = await fs.readdir(env.uploadDir);
  const sizes = await Promise.all(
    names.map((n) => fs.stat(path.join(env.uploadDir, n)).then((s) => s.size, () => 0)),
  );
  return sizes.reduce((a, b) => a + b, 0);
}

export async function uploadModelHandler(req, res) {
  if (!req.file) throw new ApiError(400, 'No file received. Send multipart/form-data with field "model".');

  const ext = path.extname(req.file.filename).toLowerCase();
  const reject = async (status, message) => {
    await fs.unlink(req.file.path).catch(() => {});
    throw new ApiError(status, message);
  };
  if (!(await verifyModelFile(req.file.path, ext))) {
    await reject(422, `Not a valid, self-contained glTF 2.0 ${ext} model`);
  }
  if ((await storedBytes()) > env.maxStorageMb * 1024 * 1024) await reject(507, 'Server storage is full');

  res.status(201).json({
    data: {
      url: `${publicBase(req)}/uploads/${req.file.filename}`,
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
    },
  });
}
