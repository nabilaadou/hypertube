import * as THREE from "three";

export type PosterTransition = {
  progress: number;
  // Centres and dimensions as fractions of the pinned viewport.
  targets: { x: number; y: number; width: number; height: number }[];
};

export const unfoldStart = 0.42;

// Move the actual textured tunnel panels to the measured first row. The DOM
// cards take over once both renderers show the same artwork in the same place.
export function createPosterHandoff(
  slabs: THREE.Mesh[],
  materials: THREE.MeshBasicMaterial[],
  camera: THREE.PerspectiveCamera,
) {
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  const panels: {
    mesh: THREE.Mesh;
    position: THREE.Vector3;
    rotation: THREE.Quaternion;
    scale: THREE.Vector3;
    index: number;
  }[] = [];
  const surrounding: { mesh: THREE.Mesh; scale: THREE.Vector3 }[] = [];
  let previousTargets: PosterTransition["targets"] | null = null;

  function restore() {
    for (const panel of panels) {
      panel.mesh.position.copy(panel.position);
      panel.mesh.quaternion.copy(panel.rotation);
      panel.mesh.scale.copy(panel.scale);
    }
    for (const slab of surrounding) slab.mesh.scale.copy(slab.scale);
    surrounding.length = 0;
    panels.length = 0;
    previousTargets = null;
  }

  return function update({ progress, targets }: PosterTransition) {
    if (progress <= unfoldStart || previousTargets !== targets) restore();
    if (progress <= unfoldStart) return;
    if (!previousTargets) {
      previousTargets = targets;
      camera.updateMatrixWorld();
      targets.forEach((target, index) => {
        let closest: THREE.Mesh | undefined;
        let best = Infinity;
        for (const slab of slabs) {
          if (!slab.visible || slab.material !== materials[index]) continue;
          slab.getWorldPosition(position);
          const depth = camera.position.z - position.z;
          if (depth < camera.near + 0.25) continue;
          position.project(camera);
          const outside = Math.max(0, Math.abs(position.x) - 0.9, Math.abs(position.y) - 0.9);
          const score = 10 * outside + depth * 0.15 + Math.abs(position.x - (2 * target.x - 1));
          if (score < best) { closest = slab; best = score; }
        }
        if (closest) panels.push({
          mesh: closest, position: closest.position.clone(), rotation: closest.quaternion.clone(),
          scale: closest.scale.clone(), index,
        });
      });
      const moving = new Set(panels.map(panel => panel.mesh));
      for (const mesh of slabs) {
        if (mesh.visible && !moving.has(mesh)) surrounding.push({ mesh, scale: mesh.scale.clone() });
      }
    }
    const remaining = 1 - THREE.MathUtils.smoothstep(progress, 0.48, 0.8);
    for (const slab of surrounding) slab.mesh.scale.copy(slab.scale).multiplyScalar(remaining);
    const placement = THREE.MathUtils.inverseLerp(unfoldStart, 0.92, Math.min(progress, 0.92));
    const t = 1 - (1 - placement) ** 2;
    const depth = 1.6;
    const viewHeight = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const viewWidth = viewHeight * camera.aspect;
    for (const panel of panels) {
      const { mesh, index } = panel;
      if (!(mesh.geometry instanceof THREE.PlaneGeometry) || !mesh.parent) continue;
      const target = targets[index];
      const aspect = materials[index].userData.imageAspect || 2 / 3;
      const width = Math.min(target.width * viewWidth, target.height * viewHeight * aspect);
      position.set((target.x - 0.5) * viewWidth, (0.5 - target.y) * viewHeight, camera.position.z - depth);
      mesh.parent.worldToLocal(position);
      mesh.position.lerpVectors(panel.position, position, t);
      const drift = Math.sin(Math.PI * placement) * (1 - placement);
      mesh.position.x += drift * (index % 2 === 0 ? -0.08 : 0.08);
      mesh.position.y += drift * 0.08;
      mesh.quaternion.slerpQuaternions(panel.rotation, facing, t);
      scale.set(width / mesh.geometry.parameters.width, width / aspect / mesh.geometry.parameters.height, 1);
      mesh.scale.lerpVectors(panel.scale, scale, t);
    }
  };
}
