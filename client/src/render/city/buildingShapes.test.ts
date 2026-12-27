import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { buildingPlan, buildingShapes, HOUSE_PLANS, SHOP_PLANS, TOWER_PLANS, type Rot } from '@spidi/shared';
import { describe, expect, it } from 'vitest';
import { buildingMeshes } from './cityView';

const ALL = [...HOUSE_PLANS, ...SHOP_PLANS, ...TOWER_PLANS, ...['tpl-fantasy-3x2x2', 'tpl-fantasy-1x2x3', 'tpl-retro-3x3x1', 'tpl-retro-3x3x5', 'tpl-church-4x8x3'].map((n) => buildingPlan(n)!)];

describe('collision shapes of the buildings', () => {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
  // one test per building: together they would exceed the time limit of a test on a busy machine
  ALL.forEach((plan, n) => {
    it(`${plan.name} has the heights of its model`, () => {
      const def = { type: 'building' as const, model: plan.name, at: [30, 2, -20] as [number, number, number], rot: (n % 4) as Rot };
      const [model] = buildingMeshes([def]);
      model.material = mat;
      model.updateMatrixWorld(true);
      const solid = new THREE.Group();
      for (const s of buildingShapes(def)) {
        if (s.kind === 'box') {
          const m = new THREE.Mesh(new THREE.BoxGeometry(s.half.x * 2, s.half.y * 2, s.half.z * 2), mat);
          m.position.set(s.at.x, s.at.y, s.at.z);
          solid.add(m);
        } else if (s.kind === 'hull') solid.add(new THREE.Mesh(new ConvexGeometry(s.points.map((p) => new THREE.Vector3(p.x, p.y, p.z))), mat));
      }
      solid.updateMatrixWorld(true);
      const top = (o: THREE.Object3D) => ray.intersectObject(o, true)[0]?.point.y ?? 2;
      const w = plan.w * plan.unit, d = plan.d * plan.unit, turned = def.rot % 2 === 1, G = 22, off: string[] = [];
      for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
        const u = ((i + 0.47) / G - 0.5) * (turned ? d : w), v = ((j + 0.53) / G - 0.5) * (turned ? w : d);
        ray.set(new THREE.Vector3(30 + u, 300, -20 + v), down);
        const a = top(model), b = top(solid);
        if (Math.abs(a - b) > 0.35) off.push(`${u.toFixed(1)},${v.toFixed(1)}: Modell ${a.toFixed(1)}, Kollision ${b.toFixed(1)}`);
      }
      // edges of gutters, railings and aerials may differ a little
      expect(off.length, `${plan.name}: ${off.slice(0, 6).join(' · ')}`).toBeLessThan(G * G * 0.03);
    });
  });
});
