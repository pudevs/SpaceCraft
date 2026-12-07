import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/models');

function hexToRgbaFactor(hex) {
  const c = new THREE.Color(hex);
  return [
    Number(c.r.toFixed(4)),
    Number(c.g.toFixed(4)),
    Number(c.b.toFixed(4)),
    1.0,
  ];
}

function mergeGeometriesToIndexed(geometries) {
  let totalVerts = 0;
  let totalIndices = 0;
  const normalized = [];

  for (const geo of geometries) {
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const idx = geo.getIndex();
    normalized.push({ pos, norm, idx, baseVert: totalVerts });
    totalVerts += pos.count;
    totalIndices += idx ? idx.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  let vCursor = 0;
  let iCursor = 0;

  for (const item of normalized) {
    const count = item.pos.count;
    for (let i = 0; i < count; i++) {
      const x = item.pos.getX(i);
      const y = item.pos.getY(i);
      const z = item.pos.getZ(i);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;

      const o = (vCursor + i) * 3;
      positions[o] = x;
      positions[o + 1] = y;
      positions[o + 2] = z;

      if (item.norm) {
        normals[o] = item.norm.getX(i);
        normals[o + 1] = item.norm.getY(i);
        normals[o + 2] = item.norm.getZ(i);
      } else {
        normals[o + 1] = 1;
      }
    }

    if (item.idx) {
      for (let i = 0; i < item.idx.count; i++) {
        indices[iCursor++] = item.baseVert + item.idx.getX(i);
      }
    } else {
      for (let i = 0; i < count; i++) {
        indices[iCursor++] = item.baseVert + i;
      }
    }
    vCursor += count;
  }

  for (const geo of geometries) {
    geo.dispose();
  }

  return {
    positions,
    normals,
    indices,
    vertexCount: totalVerts,
    indexCount: totalIndices,
    min: [Number(minX.toFixed(5)), Number(minY.toFixed(5)), Number(minZ.toFixed(5))],
    max: [Number(maxX.toFixed(5)), Number(maxY.toFixed(5)), Number(maxZ.toFixed(5))],
  };
}

function pad4(byteLen) {
  return (4 - (byteLen % 4)) % 4;
}

/**
 * Encodes multi-material meshes into a spec-compliant glTF 2.0 binary `.glb` buffer.
 * Material 0 (`primary_surface`) supports live finish color tinting in SpaceCraft 3D.
 */
function encodeGlb({ name, primitives }) {
  const binChunks = [];
  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const gltfPrimitives = [];
  let byteOffset = 0;

  const appendBin = (typedArray, target) => {
    const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const padding = pad4(raw.length);
    const viewIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: raw.length,
      ...(target ? { target } : {}),
    });
    binChunks.push(raw);
    if (padding > 0) {
      binChunks.push(Buffer.alloc(padding, 0));
    }
    byteOffset += raw.length + padding;
    return viewIndex;
  };

  for (const prim of primitives) {
    const matIndex = materials.length;
    materials.push({
      name: prim.materialName,
      pbrMetallicRoughness: {
        baseColorFactor: hexToRgbaFactor(prim.color),
        metallicFactor: prim.metalness ?? 0.05,
        roughnessFactor: prim.roughness ?? 0.72,
      },
    });

    const merged = mergeGeometriesToIndexed(prim.geometries);
    const posView = appendBin(merged.positions, 34962);
    const normView = appendBin(merged.normals, 34962);
    const idxView = appendBin(merged.indices, 34963);

    const posAcc = accessors.length;
    accessors.push({
      bufferView: posView,
      componentType: 5126, // FLOAT
      count: merged.vertexCount,
      type: 'VEC3',
      min: merged.min,
      max: merged.max,
    });

    const normAcc = accessors.length;
    accessors.push({
      bufferView: normView,
      componentType: 5126,
      count: merged.vertexCount,
      type: 'VEC3',
    });

    const idxAcc = accessors.length;
    accessors.push({
      bufferView: idxView,
      componentType: merged.indices instanceof Uint32Array ? 5125 : 5123,
      count: merged.indexCount,
      type: 'SCALAR',
    });

    gltfPrimitives.push({
      attributes: {
        POSITION: posAcc,
        NORMAL: normAcc,
      },
      indices: idxAcc,
      material: matIndex,
      mode: 4, // TRIANGLES
    });
  }

  const binBuffer = Buffer.concat(binChunks);

  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'SpaceCraft 3D First-Party Asset Pipeline',
      copyright: 'CC0-1.0 Public Domain — SpaceCraft 3D Studio',
    },
    scene: 0,
    scenes: [{ name, nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives: gltfPrimitives }],
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuffer.length }],
  };

  const jsonRaw = Buffer.from(JSON.stringify(gltfJson), 'utf8');
  const jsonPad = pad4(jsonRaw.length);
  const jsonChunkData =
    jsonPad > 0 ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]) : jsonRaw;

  const totalLength = 12 + 8 + jsonChunkData.length + 8 + binBuffer.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalLength, 8);

  const jsonChunkHeader = Buffer.alloc(8);
  jsonChunkHeader.writeUInt32LE(jsonChunkData.length, 0);
  jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binChunkHeader = Buffer.alloc(8);
  binChunkHeader.writeUInt32LE(binBuffer.length, 0);
  binChunkHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  return Buffer.concat([header, jsonChunkHeader, jsonChunkData, binChunkHeader, binBuffer]);
}

function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function cyl(rt, rb, h, segs, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function buildScandiSofa() {
  // Exact target: 2.18 x 0.94 x 0.80 m
  const w = 2.18;
  const d = 0.94;
  const h = 0.80;
  const primary = [];
  const accent = [];

  // Tapered oak legs + underframe rails
  for (const [lx, lz] of [
    [-w / 2 + 0.12, -d / 2 + 0.12],
    [w / 2 - 0.12, -d / 2 + 0.12],
    [-w / 2 + 0.12, d / 2 - 0.12],
    [w / 2 - 0.12, d / 2 - 0.12],
  ]) {
    accent.push(cyl(0.026, 0.016, 0.15, 12, lx, 0.075, lz));
  }
  accent.push(box(w - 0.16, 0.035, d - 0.16, 0, 0.165, 0));

  // Upholstered base deck, 3 seat cushions, 3 angled back cushions, sculpted arms
  primary.push(box(w - 0.28, 0.18, d - 0.08, 0, 0.27, 0.02));
  primary.push(box(w, h - 0.16, 0.17, 0, 0.16 + (h - 0.16) / 2, -d / 2 + 0.085));
  for (const side of [-1, 1]) {
    primary.push(box(0.14, 0.46, d, side * (w / 2 - 0.07), 0.39, 0));
    primary.push(cyl(0.07, 0.07, d, 12, side * (w / 2 - 0.07), 0.62, 0, Math.PI / 2, 0, 0));
  }
  const cw = (w - 0.32) / 3;
  for (const idx of [-1, 0, 1]) {
    primary.push(box(cw - 0.015, 0.12, d - 0.25, idx * cw, 0.42, 0.08));
    primary.push(box(cw - 0.02, 0.32, 0.13, idx * cw, 0.62, -d / 2 + 0.22, -0.14, 0, 0));
  }

  return encodeGlb({
    name: 'Scandi Linen 3-Seat Sofa',
    primitives: [
      { materialName: 'primary_surface', color: '#7D8B82', roughness: 0.86, geometries: primary },
      { materialName: 'accent_oak', color: '#B48E66', roughness: 0.62, geometries: accent },
    ],
  });
}

function buildOakStandingDesk() {
  // Exact target: 1.50 x 0.75 x 0.75 m
  const w = 1.50;
  const d = 0.75;
  const h = 0.75;
  const primary = [];
  const accent = [];

  // Beveled solid oak desktop
  primary.push(box(w, 0.032, d, 0, h - 0.016, 0));

  // Dual-stage steel columns, T-feet, crossbar, controller & cable tray
  for (const side of [-1, 1]) {
    const lx = side * (w / 2 - 0.14);
    accent.push(box(0.08, 0.025, d * 0.84, lx, 0.0125, 0));
    accent.push(cyl(0.025, 0.025, 0.012, 10, lx, 0.006, -d * 0.38));
    accent.push(cyl(0.025, 0.025, 0.012, 10, lx, 0.006, d * 0.38));
    accent.push(box(0.065, 0.38, 0.065, lx, 0.21, 0));
    accent.push(box(0.052, h - 0.05, 0.052, lx, (h - 0.05) / 2 + 0.02, 0));
  }
  accent.push(box(w - 0.22, 0.04, 0.08, 0, h - 0.052, 0));
  accent.push(box(w * 0.45, 0.06, 0.12, 0, h - 0.075, -d * 0.24));
  accent.push(box(0.11, 0.018, 0.05, w / 2 - 0.22, h - 0.04, d / 2 - 0.03));

  return encodeGlb({
    name: 'Motorized Oak Standing Desk',
    primitives: [
      { materialName: 'primary_surface', color: '#CFA97E', roughness: 0.58, geometries: primary },
      { materialName: 'accent_steel', color: '#262A30', roughness: 0.42, metalness: 0.45, geometries: accent },
    ],
  });
}

function buildErgonomicOfficeChair() {
  // Exact target: 0.64 x 0.64 x 1.12 m
  const primary = [];
  const accent = [];

  // 5-star caster base + gas lift + mechanism + T-arms
  const r = 0.29;
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    const cx = Math.sin(angle) * (r * 0.52);
    const cz = Math.cos(angle) * (r * 0.52);
    accent.push(box(0.036, 0.026, r, cx, 0.065, cz, 0, angle, 0));
    accent.push(cyl(0.026, 0.026, 0.032, 10, Math.sin(angle) * r, 0.026, Math.cos(angle) * r, 0, angle, Math.PI / 2));
  }
  accent.push(cyl(0.028, 0.032, 0.36, 12, 0, 0.24, 0));
  accent.push(box(0.22, 0.045, 0.24, 0, 0.43, 0));
  // Spine frame
  accent.push(box(0.06, 0.52, 0.03, 0, 0.72, -0.24, -0.06, 0, 0));
  for (const side of [-1, 1]) {
    accent.push(box(0.03, 0.22, 0.03, side * 0.27, 0.56, 0.02));
    accent.push(box(0.075, 0.024, 0.24, side * 0.27, 0.67, 0.04));
  }

  // Contoured seat, breathable mesh backrest & headrest
  primary.push(box(0.49, 0.065, 0.48, 0, 0.48, 0.03));
  primary.push(box(0.46, 0.46, 0.04, 0, 0.77, -0.21, -0.06, 0, 0));
  primary.push(box(0.28, 0.13, 0.045, 0, 1.055, -0.22, 0.08, 0, 0));

  return encodeGlb({
    name: 'Ergonomic Mesh Office Chair',
    primitives: [
      { materialName: 'primary_surface', color: '#374151', roughness: 0.78, geometries: primary },
      { materialName: 'accent_alloy', color: '#1F242B', roughness: 0.38, metalness: 0.5, geometries: accent },
    ],
  });
}

function buildNordicQueenBed() {
  // Exact target: 1.68 x 2.14 x 0.96 m
  const w = 1.68;
  const d = 2.14;
  const h = 0.96;
  const primary = [];
  const accent = [];

  // Timber frame, tapered legs, slatted headboard
  for (const [lx, lz] of [
    [-w / 2 + 0.08, -d / 2 + 0.08],
    [w / 2 - 0.08, -d / 2 + 0.08],
    [-w / 2 + 0.08, d / 2 - 0.08],
    [w / 2 - 0.08, d / 2 - 0.08],
  ]) {
    accent.push(cyl(0.03, 0.02, 0.18, 10, lx, 0.09, lz));
  }
  accent.push(box(w, 0.16, d, 0, 0.24, 0));
  accent.push(box(w, h - 0.18, 0.07, 0, 0.18 + (h - 0.18) / 2, -d / 2 + 0.035));

  // Mattress, duvet blanket, 4 pillows
  accent.push(box(w - 0.08, 0.22, d - 0.14, 0, 0.43, 0.03));
  primary.push(box(w - 0.04, 0.07, d * 0.62, 0, 0.555, d * 0.15));
  for (const px of [-w * 0.23, w * 0.23]) {
    primary.push(box(w * 0.38, 0.11, 0.34, px, 0.59, -d / 2 + 0.28, 0.12, 0, 0));
    accent.push(box(w * 0.34, 0.09, 0.28, px, 0.58, -d / 2 + 0.48, 0.05, 0, 0));
  }

  return encodeGlb({
    name: 'Nordic Timber Queen Bed',
    primitives: [
      { materialName: 'primary_surface', color: '#D8D1C5', roughness: 0.88, geometries: primary },
      { materialName: 'accent_oak', color: '#B58E65', roughness: 0.62, geometries: accent },
    ],
  });
}

function buildWalnutTvConsole() {
  // Exact target: 1.80 x 0.44 x 0.52 m
  const w = 1.80;
  const d = 0.44;
  const h = 0.52;
  const primary = [];
  const accent = [];

  // Angled legs + brass pulls + center AV shelf
  for (const [lx, lz] of [
    [-w / 2 + 0.14, -d / 2 + 0.08],
    [w / 2 - 0.14, -d / 2 + 0.08],
    [-w / 2 + 0.14, d / 2 - 0.08],
    [w / 2 - 0.14, d / 2 - 0.08],
  ]) {
    accent.push(cyl(0.02, 0.013, 0.18, 10, lx, 0.09, lz));
  }
  accent.push(box(w - 0.24, 0.025, d - 0.12, 0, 0.18, 0));

  // Main cabinet body + slatted side doors
  const bodyH = h - 0.18;
  const bodyY = 0.18 + bodyH / 2;
  primary.push(box(w, 0.028, d, 0, h - 0.014, 0));
  primary.push(box(w, 0.028, d, 0, 0.194, 0));
  primary.push(box(w, bodyH, 0.02, 0, bodyY, -d / 2 + 0.01));
  for (const sx of [-w / 2 + 0.014, -w * 0.18, w * 0.18, w / 2 - 0.014]) {
    primary.push(box(0.026, bodyH, d, sx, bodyY, 0));
  }
  primary.push(box(w * 0.34, 0.022, d - 0.04, 0, bodyY, 0));
  // Slatted cabinet doors left & right
  for (const side of [-1, 1]) {
    const doorCenter = side * (w * 0.34);
    primary.push(box(w * 0.29, bodyH - 0.05, 0.02, doorCenter, bodyY, d / 2 - 0.015));
    accent.push(box(0.014, 0.11, 0.024, doorCenter - side * 0.11, bodyY, d / 2 + 0.004));
  }

  return encodeGlb({
    name: 'Mid-Century Walnut Media Console',
    primitives: [
      { materialName: 'primary_surface', color: '#7D5A3C', roughness: 0.58, geometries: primary },
      { materialName: 'accent_brass', color: '#B5935B', roughness: 0.35, metalness: 0.6, geometries: accent },
    ],
  });
}

function buildCeramicMonsteraPlant() {
  // Exact target: 0.52 x 0.52 x 1.15 m
  const primary = [];
  const accent = [];

  // Wooden plant stand + fluted stoneware pot + dark soil
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    accent.push(cyl(0.016, 0.014, 0.34, 8, Math.cos(a) * 0.16, 0.17, Math.sin(a) * 0.16));
  }
  accent.push(cyl(0.17, 0.15, 0.32, 18, 0, 0.26, 0));
  accent.push(cyl(0.155, 0.155, 0.02, 14, 0, 0.41, 0));

  // Stems & organic foliage clusters
  const foliageOffsets = [
    [0, 0.88, 0, 0.18],
    [-0.12, 0.76, 0.09, 0.14],
    [0.13, 0.80, -0.07, 0.15],
    [0.08, 0.68, 0.12, 0.13],
    [-0.10, 0.96, -0.08, 0.13],
    [0.03, 1.03, 0.04, 0.12],
  ];
  for (const [fx, fy, fz, rad] of foliageOffsets) {
    accent.push(cyl(0.01, 0.014, fy - 0.38, 6, fx * 0.5, 0.38 + (fy - 0.38) / 2, fz * 0.5));
    const leaf = new THREE.IcosahedronGeometry(rad, 1);
    leaf.scale(1.15, 0.65, 1.1);
    leaf.translate(fx, fy, fz);
    primary.push(leaf);
  }

  return encodeGlb({
    name: 'Ceramic Planter & Monstera',
    primitives: [
      { materialName: 'primary_surface', color: '#3F6E4A', roughness: 0.72, geometries: primary },
      { materialName: 'accent_ceramic', color: '#DED7CC', roughness: 0.68, geometries: accent },
    ],
  });
}

function buildWalnutNightstand() {
  // Exact target: 0.50 x 0.42 x 0.55 m
  const w = 0.50;
  const d = 0.42;
  const h = 0.55;
  const primary = [];
  const accent = [];

  for (const [lx, lz] of [
    [-w / 2 + 0.05, -d / 2 + 0.05],
    [w / 2 - 0.05, -d / 2 + 0.05],
    [-w / 2 + 0.05, d / 2 - 0.05],
    [w / 2 - 0.05, d / 2 - 0.05],
  ]) {
    accent.push(cyl(0.016, 0.011, 0.16, 10, lx, 0.08, lz));
  }
  const bodyH = h - 0.16;
  const bodyY = 0.16 + bodyH / 2;
  primary.push(box(w, 0.024, d, 0, h - 0.012, 0));
  primary.push(box(w, 0.024, d, 0, 0.172, 0));
  primary.push(box(0.024, bodyH, d, -w / 2 + 0.012, bodyY, 0));
  primary.push(box(0.024, bodyH, d, w / 2 - 0.012, bodyY, 0));
  primary.push(box(w - 0.02, bodyH, 0.018, 0, bodyY, -d / 2 + 0.01));
  primary.push(box(w - 0.048, 0.02, d - 0.02, 0, 0.34, 0));
  primary.push(box(w - 0.052, 0.16, 0.022, 0, 0.44, d / 2 - 0.014));
  accent.push(cyl(0.014, 0.014, 0.024, 12, 0, 0.44, d / 2 + 0.008, Math.PI / 2, 0, 0));

  return encodeGlb({
    name: 'Nordic Walnut Nightstand',
    primitives: [
      { materialName: 'primary_surface', color: '#8E6B4A', roughness: 0.62, geometries: primary },
      { materialName: 'accent_brass', color: '#C5A065', roughness: 0.36, metalness: 0.55, geometries: accent },
    ],
  });
}

function buildProGamingChair() {
  // Exact target: 0.68 x 0.68 x 1.28 m
  const primary = [];
  const accent = [];
  const r = 0.31;
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    accent.push(box(0.038, 0.028, r, Math.sin(angle) * (r * 0.52), 0.065, Math.cos(angle) * (r * 0.52), 0, angle, 0));
    accent.push(cyl(0.028, 0.028, 0.034, 10, Math.sin(angle) * r, 0.028, Math.cos(angle) * r, 0, angle, Math.PI / 2));
  }
  accent.push(cyl(0.03, 0.034, 0.36, 12, 0, 0.24, 0));
  accent.push(box(0.24, 0.05, 0.26, 0, 0.43, 0));
  for (const side of [-1, 1]) {
    accent.push(box(0.032, 0.24, 0.032, side * 0.29, 0.56, 0.02));
    accent.push(box(0.085, 0.026, 0.26, side * 0.29, 0.68, 0.04));
    // Racing bolsters
    accent.push(box(0.065, 0.09, 0.48, side * 0.23, 0.50, 0.03, 0, 0, -side * 0.18));
    accent.push(box(0.075, 0.62, 0.08, side * 0.22, 0.84, -0.19, -0.06, side * 0.18, 0));
  }

  primary.push(box(0.42, 0.08, 0.48, 0, 0.48, 0.03));
  primary.push(box(0.40, 0.74, 0.065, 0, 0.88, -0.22, -0.07, 0, 0));
  primary.push(box(0.26, 0.12, 0.06, 0, 1.18, -0.20, -0.04, 0, 0));
  accent.push(box(0.28, 0.11, 0.055, 0, 0.62, -0.18));

  return encodeGlb({
    name: 'Pro Ergonomic Gaming Chair',
    primitives: [
      { materialName: 'primary_surface', color: '#1E293B', roughness: 0.64, geometries: primary },
      { materialName: 'accent_trim', color: '#10B981', roughness: 0.48, metalness: 0.18, geometries: accent },
    ],
  });
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const MODELS = [
  ['scandi-sofa-3seat.glb', buildScandiSofa],
  ['oak-standing-desk.glb', buildOakStandingDesk],
  ['ergonomic-office-chair.glb', buildErgonomicOfficeChair],
  ['nordic-queen-bed.glb', buildNordicQueenBed],
  ['walnut-tv-console.glb', buildWalnutTvConsole],
  ['ceramic-monstera-plant.glb', buildCeramicMonsteraPlant],
  ['walnut-nightstand.glb', buildWalnutNightstand],
  ['pro-gaming-chair.glb', buildProGamingChair],
];

for (const [filename, builder] of MODELS) {
  const buf = builder();
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, buf);
  console.log(`Generated ${filename} (${(buf.length / 1024).toFixed(1)} KB)`);
}
