import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'viewer-'));
process.env.UPLOAD_DIR = dir;
process.env.NODE_ENV = 'test';
const { createApp } = await import('../src/app.js');
const { default: mongoose } = await import('mongoose');

// Database tests run only when a disposable MongoDB is provided (it gets dropped).
const dbUri = process.env.MONGODB_URI_TEST;
const alice = 'a'.repeat(40);
const bob = 'b'.repeat(40);
let server, base;

before(async () => {
  if (dbUri) await mongoose.connect(dbUri);
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  if (dbUri) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
  await fs.rm(dir, { recursive: true, force: true });
});

function glb(json) {
  let text = JSON.stringify(json);
  text += ' '.repeat((4 - (text.length % 4)) % 4);
  const head = Buffer.alloc(20);
  [0x46546c67, 2, 20 + text.length, text.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  return Buffer.concat([head, Buffer.from(text)]);
}

function upload(bytes, name, token = alice) {
  const form = new FormData();
  form.append('model', new Blob([bytes]), name);
  return fetch(`${base}/api/models/upload`, { method: 'POST', body: form, headers: { 'x-owner-token': token } });
}

const api = (url, token, options = {}) =>
  fetch(`${base}/api/settings${url}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(token && { 'x-owner-token': token }) },
  });
const save = (body, token = alice) => api('', token, { method: 'POST', body: JSON.stringify(body) });
const valid = { backgroundColor: '#112233', wireframe: false };

test('uploads: accepts good models, rejects bad ones and leaves no files', async () => {
  const good = await upload(glb({ asset: { version: '2.0' } }), 'ok.glb');
  assert.equal(good.status, 201);
  assert.equal((await upload(Buffer.from('glTFjunk'), 'bad.glb')).status, 422);
  const external = { asset: { version: '2.0' }, images: [{ uri: 'https://evil.example/x.png' }] };
  assert.equal((await upload(glb(external), 'ext.glb')).status, 422);
  assert.equal((await upload(JSON.stringify(external), 'ext.gltf')).status, 422);
  assert.equal((await upload('x', 'x.html')).status, 415);
  assert.equal((await upload('x', 'x.glb', 'short')).status, 401);
  assert.equal((await fs.readdir(dir)).length, 1);
});

test('settings: require a token and validate input before touching the DB', async () => {
  assert.equal((await api('', null)).status, 401);
  assert.equal((await save({ ...valid, backgroundColor: 'red' })).status, 400);
  assert.equal((await save({ ...valid, modelUrl: 'https://evil.example/a.glb' })).status, 400);
  assert.equal((await save({ ...valid, owner: 'someone' })).status, 400);
  assert.equal((await api('/nope', alice)).status, 400);
});

test('settings: owners cannot see or delete each other\'s data', { skip: !dbUri }, async () => {
  const created = await save(valid);
  assert.equal(created.status, 201);
  const { data } = await created.json();
  assert.equal(data.owner, undefined);
  assert.equal((await (await api('', alice)).json()).data.length, 1);
  assert.equal((await (await api('', bob)).json()).data.length, 0);
  assert.equal((await api(`/${data._id}`, bob)).status, 404);
  assert.equal((await api('/latest', bob)).status, 404);
  assert.equal((await api(`/${data._id}`, bob, { method: 'DELETE' })).status, 404);
  assert.equal((await api(`/${data._id}`, alice, { method: 'DELETE' })).status, 204);
});

test('unknown API and upload paths stay 404 and never return the web app', async () => {
  for (const url of ['/api/nope', '/uploads/missing.glb']) {
    const res = await fetch(`${base}${url}`);
    assert.equal(res.status, 404);
    assert.match(res.headers.get('content-type'), /json/);
  }
});
