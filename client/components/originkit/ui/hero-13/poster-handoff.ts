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
    geometry: THREE.BufferGeometry;
    paper: THREE.PlaneGeometry;
    material: THREE.Material | THREE.Material[];
    cameraZ: number;
  }[] = [];
  const surrounding: { mesh: THREE.Mesh; material: THREE.Material; faded: THREE.MeshBasicMaterial }[] = [];
  let previousTargets: PosterTransition["targets"] | null = null;

  function restore() {
    for (const panel of panels) {
      panel.mesh.position.copy(panel.position);
      panel.mesh.quaternion.copy(panel.rotation);
      panel.mesh.scale.copy(panel.scale);
      panel.mesh.geometry = panel.geometry;
      panel.mesh.material = panel.material;
      panel.mesh.children.forEach(child => { child.visible = true; });
      panel.paper.dispose();
    }
    for (const slab of surrounding) {
      slab.mesh.material = slab.material;
      slab.mesh.children.forEach(child => { child.visible = true; });
      slab.faded.dispose();
    }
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
      const selected = new Set<THREE.Mesh>();
      targets.forEach((target, index) => {
        let closest: THREE.Mesh | undefined;
        let best = Infinity;
        for (const slab of slabs) {
          if (!slab.visible || selected.has(slab)) continue;
          slab.getWorldPosition(position);
          const depth = camera.position.z - position.z;
          if (depth < camera.near + 0.25) continue;
          position.project(camera);
          const outside = Math.max(0, Math.abs(position.x) - 0.9, Math.abs(position.y) - 0.9);
          const score = 10 * outside + depth * 0.15 + Math.abs(position.x - (2 * target.x - 1)) + (slab.material === materials[index] ? 0 : 20);
          if (score < best) { closest = slab; best = score; }
        }
        if (closest && closest.geometry instanceof THREE.PlaneGeometry) {
          selected.add(closest);
          const material = closest.material;
          closest.material = materials[index];
          const geometry = closest.geometry;
          const { width, height } = geometry.parameters;
          const paper = new THREE.PlaneGeometry(width, height, 24, 32);
          closest.geometry = paper;
          closest.children.forEach(child => { child.visible = false; });
          panels.push({
            mesh: closest, position: closest.position.clone(), rotation: closest.quaternion.clone(),
            scale: closest.scale.clone(), index, geometry, paper, material, cameraZ: camera.position.z,
          });
        }
      });
      const moving = new Set(panels.map(panel => panel.mesh));
      for (const mesh of slabs) {
        if (mesh.visible && !moving.has(mesh) && mesh.material instanceof THREE.MeshBasicMaterial) {
          const material = mesh.material;
          const faded = material.clone();
          mesh.material = faded;
          mesh.children.forEach(child => { child.visible = false; });
          surrounding.push({ mesh, material, faded });
        }
      }
    }
    const remaining = 1 - THREE.MathUtils.smoothstep(progress, unfoldStart, 0.8);
    for (const slab of surrounding) slab.faded.opacity = remaining;
    const depth = 1.6;
    const viewHeight = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const viewWidth = viewHeight * camera.aspect;
    for (const panel of panels) {
      const { mesh, index } = panel;
      if (!(mesh.geometry instanceof THREE.PlaneGeometry) || !mesh.parent) continue;
      const start = unfoldStart + 0.12 * index / Math.max(1, targets.length - 1);
      const placement = THREE.MathUtils.clamp((progress - start) / (0.92 - start), 0, 1);
      const t = 1 - (1 - placement) ** 2;
      // Adapt the landing page's curl and ripple to a sheet lifted from its left edge.
      const bend = Math.sin(Math.PI * placement) * (1 - 0.2 * placement);
      const vertices = panel.paper.attributes.position;
      const { width: paperWidth, height: paperHeight } = panel.paper.parameters;
      for (let vertex = 0; vertex < vertices.count; vertex++) {
        const x = panel.paper.attributes.uv.getX(vertex);
        const y = panel.paper.attributes.uv.getY(vertex) - 0.5;
        const wave = Math.sin(7 * y - 3 * x + 2 * placement);
        vertices.setXYZ(vertex,
          (x - 0.5 - 0.14 * bend * x * x) * paperWidth,
          (y + 0.04 * bend * x * wave) * paperHeight,
          paperWidth * bend * (1.4 * x * x + 0.1 * x * wave));
      }
      vertices.needsUpdate = true;
      const target = targets[index];
      const aspect = materials[index].userData.imageAspect || 2 / 3;
      const width = Math.min(target.width * viewWidth, target.height * viewHeight * aspect);
      position.set((target.x - 0.5) * viewWidth, (0.5 - target.y) * viewHeight, camera.position.z - depth);
      mesh.parent.worldToLocal(position);
      mesh.position.copy(panel.position);
      mesh.position.z += camera.position.z - panel.cameraZ;
      mesh.position.lerp(position, t);
      const arc = Math.sin(Math.PI * placement);
      mesh.position.x += arc * (index % 2 === 0 ? -0.14 : 0.14);
      mesh.position.y += arc * 0.18;
      mesh.quaternion.slerpQuaternions(panel.rotation, facing, t);
      scale.set(width / mesh.geometry.parameters.width, width / aspect / mesh.geometry.parameters.height, 1);
      mesh.scale.lerpVectors(panel.scale, scale, t);
    }
  };
}
