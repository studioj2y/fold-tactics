import * as THREE from 'three';
import type { CardstockDisposableBucket } from './CardstockMaterial';

export interface MergeStaticMeshesOptions {
  /** 将 Cardstock 材质颜色烘焙入顶点色，使跨配色/跨阵营同参数纸艺网格合并为极少 Draw Call */
  readonly bakePaperColor?: boolean;
  /** 允许共享材质的静态接触影 decal（userData.batchContactDecal）合批为单个透明网格 */
  readonly includeContactDecals?: boolean;
}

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

function normalizeMeshGeometry(
  mesh: THREE.Mesh,
  invRoot: THREE.Matrix4,
  colorMultiplier?: THREE.Color | null
): NormalizedChunk | null {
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
    const cr = colorMultiplier ? colorMultiplier.r : 1;
    const cg = colorMultiplier ? colorMultiplier.g : 1;
    const cb = colorMultiplier ? colorMultiplier.b : 1;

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

      color[i3] = (colorAttr ? colorAttr.getX(i) : 1) * cr;
      color[i3 + 1] = (colorAttr ? colorAttr.getY(i) : 1) * cg;
      color[i3 + 2] = (colorAttr ? colorAttr.getZ(i) : 1) * cb;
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

interface MergeBucketEntry {
  readonly meshes: THREE.Mesh[];
  readonly bakeColor: boolean;
  readonly targetMaterial: THREE.Material;
  readonly isContactDecal: boolean;
}

function collectMergeBuckets(
  root: THREE.Object3D,
  skipSet?: ReadonlySet<THREE.Object3D>,
  options?: MergeStaticMeshesOptions,
  onlyVisible = false
): Map<string, MergeBucketEntry> {
  const bakePaperColor = Boolean(options?.bakePaperColor);
  const includeContactDecals = Boolean(options?.includeContactDecals);
  const buckets = new Map<string, MergeBucketEntry>();

  const collect = (node: THREE.Object3D): void => {
    if (onlyVisible && !node.visible) return;
    if (skipSet?.has(node)) return;
    if ((node as THREE.InstancedMesh).isInstancedMesh) return;
    if (node.userData?.animated === true) return;

    const isContactDecal = includeContactDecals && node.userData?.batchContactDecal === true;
    if (node.userData?.skipGtao === true && !isContactDecal) return;

    const asMesh = node as THREE.Mesh;
    if (asMesh.isMesh) {
      const mat = asMesh.material;
      if (
        !Array.isArray(mat) &&
        mat &&
        (mat.transparent !== true || isContactDecal) &&
        asMesh.userData?.noMerge !== true &&
        asMesh.geometry?.getAttribute('position')
      ) {
        const hexKind = String(asMesh.userData?.hexKind ?? '');
        const paperBatchKey =
          bakePaperColor && !isContactDecal && typeof mat.userData?.paperBatchKey === 'string'
            ? (mat.userData.paperBatchKey as string)
            : null;
        const getWhitePaperMat =
          paperBatchKey && typeof mat.userData?.getWhitePaperMat === 'function'
            ? (mat.userData.getWhitePaperMat as () => THREE.Material)
            : null;

        const decalOpacityKey =
          isContactDecal && typeof asMesh.userData?.contactDecalOpacity === 'string'
            ? (asMesh.userData.contactDecalOpacity as string)
            : null;
        const key = paperBatchKey
          ? `p:${paperBatchKey}|${asMesh.castShadow ? 1 : 0}|${asMesh.receiveShadow ? 1 : 0}|${asMesh.renderOrder}|${hexKind}`
          : decalOpacityKey
            ? `d:${decalOpacityKey}|${asMesh.renderOrder}`
            : `${isContactDecal ? 'd:' : 'm:'}${mat.uuid}|${asMesh.castShadow ? 1 : 0}|${asMesh.receiveShadow ? 1 : 0}|${asMesh.renderOrder}|${hexKind}`;

        let entry = buckets.get(key);
        if (!entry) {
          entry = {
            meshes: [],
            bakeColor: Boolean(getWhitePaperMat),
            targetMaterial: getWhitePaperMat ? getWhitePaperMat() : mat,
            isContactDecal
          };
          buckets.set(key, entry);
        }
        entry.meshes.push(asMesh);
      }
    }

    for (const child of node.children) {
      collect(child);
    }
  };

  collect(root);
  return buckets;
}

function buildMergedGeometryFromBucket(
  entry: MergeBucketEntry,
  invRoot: THREE.Matrix4
): THREE.BufferGeometry | null {
  const chunks: NormalizedChunk[] = [];
  let totalVertices = 0;

  for (const mesh of entry.meshes) {
    const colorMult =
      entry.bakeColor && !Array.isArray(mesh.material)
        ? ((mesh.material as THREE.MeshLambertMaterial).color ?? null)
        : null;
    const chunk = normalizeMeshGeometry(mesh, invRoot, colorMult);
    if (!chunk) continue;
    chunks.push(chunk);
    totalVertices += chunk.count;
  }

  if (chunks.length < 2 || totalVertices === 0) return null;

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
  return mergedGeo;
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
  skipSet?: ReadonlySet<THREE.Object3D>,
  options?: MergeStaticMeshesOptions
): void {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const buckets = collectMergeBuckets(root, skipSet, options, false);

  let mergedAny = false;

  for (const entry of buckets.values()) {
    if (entry.meshes.length < 2) continue;

    const mergedGeo = buildMergedGeometryFromBucket(entry, invRoot);
    if (!mergedGeo) continue;

    const sampleMesh = entry.meshes[0]!;
    for (const mesh of entry.meshes) {
      while (mesh.children.length > 0) {
        root.attach(mesh.children[0]!);
      }
      mesh.removeFromParent();
    }

    const mergedMesh = new THREE.Mesh(mergedGeo, entry.targetMaterial);
    mergedMesh.castShadow = sampleMesh.castShadow;
    mergedMesh.receiveShadow = sampleMesh.receiveShadow;
    mergedMesh.renderOrder = sampleMesh.renderOrder;
    if (entry.isContactDecal) {
      mergedMesh.userData.skipGtao = true;
      mergedMesh.userData.batchContactDecal = true;
    }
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

/**
 * 非破坏性跨节点静态合批：保持 `sourceRoot` 内原始缓存网格结构不变（仅置 `visible = false`），
 * 将合并后的少量大网格输出至 `targetGroup`，便于增量地形/单位局部刷新后随时恢复重批。
 */
export function buildNonDestructiveStaticBatches(
  sourceRoot: THREE.Object3D,
  targetGroup: THREE.Group,
  bucket: CardstockDisposableBucket,
  skipSet?: ReadonlySet<THREE.Object3D>,
  options?: MergeStaticMeshesOptions
): THREE.Mesh[] {
  sourceRoot.updateMatrixWorld(true);
  targetGroup.updateMatrixWorld(true);
  const invTarget = targetGroup.matrixWorld.clone().invert();
  const buckets = collectMergeBuckets(sourceRoot, skipSet, options, true);
  const hiddenSources: THREE.Mesh[] = [];

  for (const entry of buckets.values()) {
    if (entry.meshes.length < 2) continue;
    const mergedGeo = buildMergedGeometryFromBucket(entry, invTarget);
    if (!mergedGeo) continue;

    const sampleMesh = entry.meshes[0]!;
    for (const mesh of entry.meshes) {
      mesh.visible = false;
      hiddenSources.push(mesh);
    }

    const mergedMesh = new THREE.Mesh(mergedGeo, entry.targetMaterial);
    mergedMesh.castShadow = sampleMesh.castShadow;
    mergedMesh.receiveShadow = sampleMesh.receiveShadow;
    mergedMesh.renderOrder = sampleMesh.renderOrder;
    if (entry.isContactDecal) {
      mergedMesh.userData.skipGtao = true;
      mergedMesh.userData.batchContactDecal = true;
    }
    const hexKind = sampleMesh.userData?.hexKind;
    if (hexKind !== undefined && hexKind !== '') {
      mergedMesh.userData.hexKind = hexKind;
    }
    targetGroup.add(mergedMesh);
    bucket.geometries.push(mergedGeo);
  }

  return hiddenSources;
}

/**
 * 将战术提示覆盖层（和纸移动格/边界线/迷雾边线/ZOC/威胁圈等透明 MeshBasicMaterial 网格）
 * 按同材质 + renderOrder + overlayKind 合并为极少 Draw Call，保留原有 `skipGtao` 与 `overlayKind` 标记。
 */
export function mergeTransparentOverlayMeshes(
  root: THREE.Object3D,
  bucket: CardstockDisposableBucket
): void {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const buckets = new Map<string, THREE.Mesh[]>();

  root.traverse((node) => {
    if ((node as THREE.InstancedMesh).isInstancedMesh) return;
    const asMesh = node as THREE.Mesh;
    if (!asMesh.isMesh || !asMesh.visible) return;
    const mat = asMesh.material;
    if (Array.isArray(mat) || !mat || !asMesh.geometry?.getAttribute('position')) return;
    const overlayKind = String(asMesh.userData?.overlayKind ?? '');
    const key = `${mat.uuid}|${asMesh.renderOrder}|${overlayKind}`;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(asMesh);
  });

  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const entry: MergeBucketEntry = {
      meshes,
      bakeColor: false,
      targetMaterial: meshes[0]!.material as THREE.Material,
      isContactDecal: false
    };
    const mergedGeo = buildMergedGeometryFromBucket(entry, invRoot);
    if (!mergedGeo) continue;

    const sample = meshes[0]!;
    for (const m of meshes) {
      m.removeFromParent();
    }
    const merged = new THREE.Mesh(mergedGeo, entry.targetMaterial);
    merged.renderOrder = sample.renderOrder;
    merged.castShadow = false;
    merged.receiveShadow = false;
    merged.userData.skipGtao = true;
    if (sample.userData?.overlayKind !== undefined) {
      merged.userData.overlayKind = sample.userData.overlayKind;
    }
    root.add(merged);
    bucket.geometries.push(mergedGeo);
  }
}
