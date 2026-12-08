import * as THREE from 'three';
import type { CardstockDisposableBucket } from './CardstockMaterial';

interface NormalizedChunk {
  readonly pos: Float32Array;
  readonly norm: Float32Array;
  readonly uv: Float32Array;
  readonly color: Float32Array;
  readonly count: number;
}

function flipTriangleWinding(arr: Float32Array, itemSize: number, vertexCount: number): void {
  for (let i = 0; i + 2 < vertexCount; i += 3) {
    const o1 = (i + 1) * itemSize;
    const o2 = (i + 2) * itemSize;
    for (let k = 0; k < itemSize; k++) {
      const tmp = arr[o1 + k]!;
      arr[o1 + k] = arr[o2 + k]!;
      arr[o2 + k] = tmp;
    }
  }
}

function normalizeMeshGeometry(mesh: THREE.Mesh, invRoot: THREE.Matrix4): NormalizedChunk | null {
  const srcGeo = mesh.geometry;
  if (!srcGeo?.getAttribute('position')) return null;

  const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
  try {
    if (!geo.getAttribute('normal')) {
      geo.computeVertexNormals();
    }

    const relMatrix = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
    const negativeDet = relMatrix.determinant() < 0;
    geo.applyMatrix4(relMatrix);

    const posAttr = geo.getAttribute('position');
    const normAttr = geo.getAttribute('normal');
    const uvAttr = geo.getAttribute('uv');
    const colorAttr = geo.getAttribute('color');
    const count = posAttr.count;
    if (count === 0) return null;

    const pos = new Float32Array(count * 3);
    const norm = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    const color = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i2 = i * 2;
      pos[i3] = posAttr.getX(i);
      pos[i3 + 1] = posAttr.getY(i);
      pos[i3 + 2] = posAttr.getZ(i);

      norm[i3] = normAttr ? normAttr.getX(i) : 0;
      norm[i3 + 1] = normAttr ? normAttr.getY(i) : 1;
      norm[i3 + 2] = normAttr ? normAttr.getZ(i) : 0;

      uv[i2] = uvAttr ? uvAttr.getX(i) : 0;
      uv[i2 + 1] = uvAttr ? uvAttr.getY(i) : 0;

      color[i3] = colorAttr ? colorAttr.getX(i) : 1;
      color[i3 + 1] = colorAttr ? colorAttr.getY(i) : 1;
      color[i3 + 2] = colorAttr ? colorAttr.getZ(i) : 1;
    }

    if (negativeDet) {
      flipTriangleWinding(pos, 3, count);
      flipTriangleWinding(norm, 3, count);
      flipTriangleWinding(uv, 2, count);
      flipTriangleWinding(color, 3, count);
    }

    return { pos, norm, uv, color, count };
  } finally {
    geo.dispose();
  }
}

function pruneEmptyChildGroups(
  node: THREE.Object3D,
  root: THREE.Object3D,
  skipSet?: ReadonlySet<THREE.Object3D>
): void {
  for (let i = node.children.length - 1; i >= 0; i--) {
    const child = node.children[i]!;
    if (skipSet?.has(child)) continue;
    if ((child as THREE.InstancedMesh).isInstancedMesh) continue;
    if (child.userData?.skipGtao === true || child.userData?.animated === true) continue;

    pruneEmptyChildGroups(child, root, skipSet);

    if (
      child !== root &&
      (child as THREE.Group).isGroup &&
      child.children.length === 0
    ) {
      child.removeFromParent();
    }
  }
}

/**
 * 将 `root` 下静态非透明且同材质/同阴影状态的网格按批次合并为少量 draw call，
 * 跳过 `skipSet`、`InstancedMesh`、`skipGtao`、`animated` 与 `noMerge` 节点，并将新几何体登记到 `bucket`。
 */
export function mergeStaticMeshesInGroup(
  root: THREE.Object3D,
  bucket: CardstockDisposableBucket,
  skipSet?: ReadonlySet<THREE.Object3D>
): void {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();

  const buckets = new Map<string, THREE.Mesh[]>();

  const collect = (node: THREE.Object3D): void => {
    if (skipSet?.has(node)) return;
    if ((node as THREE.InstancedMesh).isInstancedMesh) return;
    if (node.userData?.skipGtao === true || node.userData?.animated === true) return;

    const asMesh = node as THREE.Mesh;
    if (asMesh.isMesh) {
      const mat = asMesh.material;
      if (
        !Array.isArray(mat) &&
        mat &&
        mat.transparent !== true &&
        asMesh.userData?.noMerge !== true &&
        asMesh.geometry?.getAttribute('position')
      ) {
        const hexKind = String(asMesh.userData?.hexKind ?? '');
        const key = `${mat.uuid}|${asMesh.castShadow ? 1 : 0}|${asMesh.receiveShadow ? 1 : 0}|${asMesh.renderOrder}|${hexKind}`;
        let list = buckets.get(key);
        if (!list) {
          list = [];
          buckets.set(key, list);
        }
        list.push(asMesh);
      }
    }

    for (const child of node.children) {
      collect(child);
    }
  };

  collect(root);

  let mergedAny = false;

  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;

    const chunks: NormalizedChunk[] = [];
    let totalVertices = 0;

    for (const mesh of meshes) {
      const chunk = normalizeMeshGeometry(mesh, invRoot);
      if (!chunk) continue;
      chunks.push(chunk);
      totalVertices += chunk.count;
    }

    if (chunks.length < 2 || totalVertices === 0) continue;

    const mergedPos = new Float32Array(totalVertices * 3);
    const mergedNorm = new Float32Array(totalVertices * 3);
    const mergedUv = new Float32Array(totalVertices * 2);
    const mergedColor = new Float32Array(totalVertices * 3);

    let offset = 0;
    for (const chunk of chunks) {
      mergedPos.set(chunk.pos, offset * 3);
      mergedNorm.set(chunk.norm, offset * 3);
      mergedUv.set(chunk.uv, offset * 2);
      mergedColor.set(chunk.color, offset * 3);
      offset += chunk.count;
    }

    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
    mergedGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
    mergedGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
    mergedGeo.setAttribute('color', new THREE.BufferAttribute(mergedColor, 3));
    mergedGeo.computeBoundingBox();
    mergedGeo.computeBoundingSphere();

    const sampleMesh = meshes[0]!;
    for (const mesh of meshes) {
      while (mesh.children.length > 0) {
        root.attach(mesh.children[0]!);
      }
      mesh.removeFromParent();
    }

    const mergedMesh = new THREE.Mesh(mergedGeo, sampleMesh.material);
    mergedMesh.castShadow = sampleMesh.castShadow;
    mergedMesh.receiveShadow = sampleMesh.receiveShadow;
    mergedMesh.renderOrder = sampleMesh.renderOrder;
    const hexKind = sampleMesh.userData?.hexKind;
    if (hexKind !== undefined && hexKind !== '') {
      mergedMesh.userData.hexKind = hexKind;
    }

    root.add(mergedMesh);
    bucket.geometries.push(mergedGeo);
    mergedAny = true;
  }

  if (mergedAny) {
    pruneEmptyChildGroups(root, root, skipSet);
  }
}
