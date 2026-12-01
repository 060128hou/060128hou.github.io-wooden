import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {gunzipSync} from 'node:zlib';
import {assetDirectory, databaseFile} from '../scripts/zodiac/catalog.mjs';

test('Each clock position resolves to its own database record, 3D carving and rendered cover', () => {
  const db = new DatabaseSync(databaseFile, {readOnly: true});
  let rows;
  try {
    rows = db.prepare('SELECT c.slug,c.slot,f.model_path,f.cover_path FROM carving c JOIN model_file f USING (slug) ORDER BY slot').all();
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  } finally { db.close(); }
  const {items} = JSON.parse(readFileSync(new URL('catalog.json', assetDirectory), 'utf8'));
  assert.equal(items.length, 12);
  assert.equal(rows.length, items.length);
  assert.equal(items.map(item => item.branch).join(''), '子丑寅卯辰巳午未申酉戌亥');
  const meshHashes = new Set();
  const coverHashes = new Set();
  for (const [slot, item] of items.entries()) {
    assert.deepEqual([item.slot, item.id, item.model, item.cover], [slot, rows[slot].slug, rows[slot].model_path, rows[slot].cover_path]);
    assert(item.size.length === 3 && item.size.every((value, i) => value > 0 && item.blank[i] > value));
    const mesh = gunzipSync(readFileSync(new URL(item.id + '.glb.gz', assetDirectory)));
    assert.equal(mesh.toString('ascii', 0, 4), 'glTF');
    assert.equal(mesh.readUInt32LE(4), 2);
    assert.equal(mesh.readUInt32LE(8), mesh.length);
    const gltf = JSON.parse(mesh.toString('utf8', 20, 20 + mesh.readUInt32LE(12)));
    assert(gltf.meshes.length && gltf.meshes[0].primitives[0].attributes.POSITION !== undefined);
    const cover = readFileSync(new URL(item.id + '.webp', assetDirectory));
    assert.equal(cover.toString('ascii', 0, 4), 'RIFF');
    assert.equal(cover.toString('ascii', 8, 12), 'WEBP');
    meshHashes.add(createHash('sha256').update(mesh).digest('hex'));
    coverHashes.add(createHash('sha256').update(cover).digest('hex'));
  }
  assert.equal(meshHashes.size, items.length);
  assert.equal(coverHashes.size, items.length);
});
