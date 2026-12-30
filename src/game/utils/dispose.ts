import type { Material } from '@babylonjs/core/Materials/material';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

/**
 * Safely disposes unique materials (and optionally their owned textures) attached
 * to child meshes of a node before disposing the node hierarchy itself.
 * Pass `skipMaterialNames` / `skipPrefix` if any material belongs to a shared cache.
 */
export function disposeHierarchyWithMaterials(
  root: TransformNode,
  opts?: {
    disposeTextures?: boolean;
    skipTextures?: Set<BaseTexture>;
    skipMaterials?: Set<Material>;
  }
): void {
  const mats = new Set<Material>();
  const meshes = root.getChildMeshes(false);
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i].material;
    if (m && (!opts?.skipMaterials || !opts.skipMaterials.has(m))) {
      mats.add(m);
    }
  }

  if (opts?.disposeTextures) {
    const textures = new Set<BaseTexture>();
    mats.forEach((mat) => {
      const candidate = mat as unknown as {
        diffuseTexture?: BaseTexture | null;
        emissiveTexture?: BaseTexture | null;
        baseTexture?: BaseTexture | null;
        bumpTexture?: BaseTexture | null;
        metallicRoughnessTexture?: BaseTexture | null;
      };
      const refs = [
        candidate.diffuseTexture,
        candidate.emissiveTexture,
        candidate.baseTexture,
        candidate.bumpTexture,
        candidate.metallicRoughnessTexture,
      ];
      for (const tex of refs) {
        if (tex && (!opts.skipTextures || !opts.skipTextures.has(tex))) {
          textures.add(tex);
        }
      }
    });
    textures.forEach((t) => {
      t.dispose();
    });
  }

  mats.forEach((mat) => mat.dispose());
  root.dispose();
}
