/**
 * Loads the Warriors model files from disk for tests. Node can't decode the WebP textures, so the
 * textures are taken out of each file first; meshes, bones, materials and clips stay as shipped.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { installModel, MODEL_FILES } from '../../src/board3d/sets/warriors';

const DIR = fileURLToPath(new URL('../../public/sets/warriors/', import.meta.url));

/** A GLB with its images, textures and texture references removed. */
export function withoutTextures(glb: Buffer): ArrayBuffer {
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));
  const bin = glb.subarray(20 + jsonLength);
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const m of json.materials ?? []) {
    const pbr = m.pbrMetallicRoughness ?? {};
    delete pbr.baseColorTexture;
    delete pbr.metallicRoughnessTexture;
    delete m.normalTexture;
    delete m.occlusionTexture;
    delete m.emissiveTexture;
  }
  const strip = (list?: string[]) => list?.filter((e) => e !== 'EXT_texture_webp' && e !== 'KHR_texture_transform');
  json.extensionsUsed = strip(json.extensionsUsed);
  json.extensionsRequired = strip(json.extensionsRequired);
  let text = Buffer.from(JSON.stringify(json), 'utf8');
  if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - (text.length % 4), 0x20)]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + text.length + bin.length, 8);
  header.writeUInt32LE(text.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const out = Buffer.concat([header, text, bin]);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

const ready = new Map<string, Promise<void>>();

/** Puts every model into the Warriors set (the phone-friendly "lite" copies if asked). */
export function loadWarriors(lite = false): Promise<void> {
  const key = lite ? 'lite' : 'full';
  if (!ready.has(key)) ready.set(key, load(lite));
  return ready.get(key)!;
}

async function load(lite: boolean): Promise<void> {
  {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(
      MODEL_FILES.map(async (name) => {
        const data = withoutTextures(readFileSync(`${DIR}${lite ? 'lite/' : ''}${name}.glb`));
        const gltf = await new Promise<GLTF>((resolve, reject) => loader.parse(data, '', resolve, reject));
        installModel(name, gltf);
      }),
    );
  }
}
