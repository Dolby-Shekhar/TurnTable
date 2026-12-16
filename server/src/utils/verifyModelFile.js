import fs from 'node:fs/promises';

const GLB_MAGIC = 0x46546c67; // "glTF"
const JSON_CHUNK = 0x4e4f534a; // "JSON"

/** A model must be glTF 2.x and self-contained: external URIs would make viewers call third-party hosts. */
function isSafeGltf(json) {
  if (!/^2\./.test(String(json?.asset?.version))) return false;
  for (const key of ['buffers', 'images']) {
    const list = json[key] ?? [];
    if (!Array.isArray(list)) return false;
    if (list.some((item) => item?.uri !== undefined && !String(item.uri).startsWith('data:'))) return false;
  }
  return true;
}

async function readGlbJson(filePath) {
  const handle = await fs.open(filePath, 'r');
  try {
    const { size } = await handle.stat();
    const head = Buffer.alloc(20);
    const { bytesRead } = await handle.read(head, 0, 20, 0);
    if (bytesRead < 20) return null;
    const chunkLength = head.readUInt32LE(12);
    const valid =
      head.readUInt32LE(0) === GLB_MAGIC &&
      head.readUInt32LE(4) === 2 &&
      head.readUInt32LE(8) === size &&
      head.readUInt32LE(16) === JSON_CHUNK &&
      chunkLength <= size - 20;
    if (!valid) return null;
    const body = Buffer.alloc(chunkLength);
    await handle.read(body, 0, chunkLength, 20);
    return JSON.parse(body.toString('utf8'));
  } finally {
    await handle.close();
  }
}

export async function verifyModelFile(filePath, ext) {
  try {
    const json = ext === '.glb' ? await readGlbJson(filePath) : JSON.parse(await fs.readFile(filePath, 'utf8'));
    return isSafeGltf(json);
  } catch {
    return false;
  }
}
