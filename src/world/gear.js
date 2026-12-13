// Weapon models: floating over the Forge's pedestals, and (smaller) in the wanderer's hand.
import * as THREE from 'three';

// Each piece is built around its centre so it can spin in place. `C` is the glow colour.
export function makeGear(type, C) {
  const g = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({ color: 0xb4bac2, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x4a4040, flatShading: true });
  const wood = new THREE.MeshLambertMaterial({ color: 0x6a4a32, flatShading: true });
  const gold = new THREE.MeshLambertMaterial({ color: 0xc6a15b, flatShading: true });
  const glowM = new THREE.MeshBasicMaterial({ color: C, toneMapped: false });
  const add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  const blade = (len, w) => {
    add(new THREE.BoxGeometry(w, len, 0.035), steel, 0, len / 2 - 0.25);
    add(new THREE.ConeGeometry(w * 0.72, 0.2, 4), steel, 0, len - 0.15, 0, 0, Math.PI / 4).scale.set(1, 1, 0.35);
    add(new THREE.BoxGeometry(w * 0.25, len * 0.75, 0.04), glowM, 0, len * 0.42 - 0.25);
    add(new THREE.BoxGeometry(w * 3.6, 0.07, 0.1), gold, 0, -0.27);
    add(new THREE.BoxGeometry(0.07, len * 0.28, 0.07), wood, 0, -0.32 - len * 0.14);
    add(new THREE.SphereGeometry(0.06, 6, 4), gold, 0, -0.34 - len * 0.28);
  };
  switch (type) {
    case 'Longsword':
      blade(1.05, 0.1);
      g.scale.setScalar(0.95);
      break;
    case 'Greatsword':
      blade(1.35, 0.17);
      g.scale.setScalar(0.85);
      break;
    case 'Catalyst': {
      add(new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6), wood, 0, -0.1);
      for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.03, 0.22, 0.03), gold, Math.cos(i * 2.1) * 0.09, 0.62, Math.sin(i * 2.1) * 0.09, Math.sin(i * 2.1) * 0.4, 0, -Math.cos(i * 2.1) * 0.4);
      add(new THREE.IcosahedronGeometry(0.13, 0), glowM, 0, 0.78);
      break;
    }
    case 'Gun': {
      // an old revolver: long barrel, cylinder, wooden grip, brass fittings, a glowing muzzle
      add(new THREE.BoxGeometry(0.07, 0.5, 0.08), dark, 0, 0.2);
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 6), steel, 0, -0.06);
      add(new THREE.BoxGeometry(0.09, 0.12, 0.12), dark, 0, -0.17);
      add(new THREE.BoxGeometry(0.08, 0.3, 0.12), wood, 0, -0.33, 0.1, -0.6);
      add(new THREE.TorusGeometry(0.06, 0.012, 4, 10, Math.PI), gold, 0, -0.24, 0.1, 0, Math.PI / 2, 0);
      add(new THREE.BoxGeometry(0.1, 0.03, 0.1), gold, 0, 0.05);
      add(new THREE.BoxGeometry(0.02, 0.05, 0.03), dark, 0, 0.42, -0.05);
      add(new THREE.TorusGeometry(0.04, 0.014, 4, 10), glowM, 0, 0.46, 0, Math.PI / 2);
      break;
    }
    case 'Bow': {
      const arc = add(new THREE.TorusGeometry(0.62, 0.035, 4, 16, Math.PI * 0.9), wood, -0.15, 0, 0, 0, 0, Math.PI * 0.55);
      const a = Math.PI * 0.55;
      const p1 = new THREE.Vector3(-0.15 + Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0);
      const p2 = new THREE.Vector3(-0.15 + Math.cos(a + Math.PI * 0.9) * 0.62, Math.sin(a + Math.PI * 0.9) * 0.62, 0);
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), new THREE.LineBasicMaterial({ color: C })));
      add(new THREE.BoxGeometry(0.06, 0.18, 0.07), dark, -0.15 + Math.cos(a + Math.PI * 0.45) * 0.62, Math.sin(a + Math.PI * 0.45) * 0.62, 0, 0, 0, a + Math.PI * 0.45);
      arc.castShadow = true;
      break;
    }
    case 'Great Hammer':
      add(new THREE.CylinderGeometry(0.045, 0.055, 1.2, 6), wood, 0, -0.15);
      add(new THREE.BoxGeometry(0.5, 0.28, 0.28), dark, 0, 0.5);
      add(new THREE.BoxGeometry(0.52, 0.06, 0.3), glowM, 0, 0.5);
      add(new THREE.BoxGeometry(0.1, 0.32, 0.32), steel, 0.27, 0.5);
      add(new THREE.BoxGeometry(0.1, 0.32, 0.32), steel, -0.27, 0.5);
      break;
    case 'Shield':
      add(new THREE.CylinderGeometry(0.48, 0.48, 0.07, 14), new THREE.MeshLambertMaterial({ color: 0x6a5038, flatShading: true }), 0, 0, 0, Math.PI / 2);
      add(new THREE.TorusGeometry(0.48, 0.035, 4, 20), steel);
      add(new THREE.SphereGeometry(0.12, 8, 6), glowM, 0, 0, 0.05).scale.set(1, 1, 0.6);
      add(new THREE.BoxGeometry(0.07, 0.92, 0.05), steel, 0, 0, 0.04);
      add(new THREE.BoxGeometry(0.92, 0.07, 0.05), steel, 0, 0, 0.04);
      break;
    case 'Armor':
      add(new THREE.CylinderGeometry(0.28, 0.34, 0.62, 8), steel, 0, 0);
      add(new THREE.SphereGeometry(0.17, 7, 5), steel, 0.37, 0.24).scale.set(1, 0.75, 1);
      add(new THREE.SphereGeometry(0.17, 7, 5), steel, -0.37, 0.24).scale.set(1, 0.75, 1);
      add(new THREE.CylinderGeometry(0.35, 0.36, 0.08, 8), gold, 0, -0.3);
      add(new THREE.BoxGeometry(0.06, 0.34, 0.02), glowM, 0, 0.02, 0.33);
      add(new THREE.BoxGeometry(0.22, 0.06, 0.02), glowM, 0, 0.1, 0.33);
      break;
    case 'Tome':
      add(new THREE.BoxGeometry(0.58, 0.12, 0.44), new THREE.MeshLambertMaterial({ color: 0x405b45, flatShading: true }), 0, 0, 0, 0.35);
      add(new THREE.BoxGeometry(0.52, 0.1, 0.4), new THREE.MeshBasicMaterial({ color: 0xe9dcb8, toneMapped: false }), 0, 0.02, 0.02, 0.35);
      add(new THREE.BoxGeometry(0.1, 0.13, 0.46), gold, -0.25, 0, 0, 0.35);
      for (let i = 0; i < 3; i++) add(new THREE.OctahedronGeometry(0.035), glowM, -0.15 + i * 0.15, 0.25 + (i % 2) * 0.08, 0);
      break;
    case 'Ring':
      add(new THREE.TorusGeometry(0.2, 0.05, 6, 18), gold);
      add(new THREE.OctahedronGeometry(0.09), glowM, 0, 0.26).scale.set(1, 1.3, 1);
      break;
    case 'Talisman':
      add(new THREE.TorusGeometry(0.1, 0.018, 4, 12), gold, 0, 0.42);
      add(new THREE.OctahedronGeometry(0.2), glowM, 0, 0).scale.set(1, 1.5, 0.5);
      add(new THREE.TorusGeometry(0.24, 0.02, 4, 16), gold, 0, 0, 0, 0, 0, 0);
      break;
    case 'Chakram': {
      add(new THREE.TorusGeometry(0.4, 0.06, 4, 24), steel);
      add(new THREE.TorusGeometry(0.3, 0.025, 4, 24), glowM);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(new THREE.ConeGeometry(0.06, 0.16, 4), steel, Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0, 0, 0, a - Math.PI / 2);
      }
      add(new THREE.BoxGeometry(0.12, 0.05, 0.06), wood, 0, -0.29); // grip
      break;
    }
    case 'Twin Daggers': {
      for (const s of [-1, 1]) {
        const d = new THREE.Group();
        const part = (geo, m, y) => {
          const o = new THREE.Mesh(geo, m);
          o.position.y = y;
          o.castShadow = true;
          d.add(o);
        };
        part(new THREE.BoxGeometry(0.09, 0.55, 0.03), steel, 0.28);
        part(new THREE.BoxGeometry(0.03, 0.42, 0.035), glowM, 0.25);
        part(new THREE.ConeGeometry(0.065, 0.14, 4), steel, 0.62);
        part(new THREE.BoxGeometry(0.28, 0.05, 0.07), gold, 0);
        part(new THREE.CylinderGeometry(0.03, 0.035, 0.2, 6), wood, -0.12);
        d.rotation.z = s * 0.45;
        d.position.x = s * 0.12;
        g.add(d);
      }
      g.position.y = -0.1;
      break;
    }
    case 'Shuriken': {
      const sh = new THREE.Shape();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 0.11 : 0.42;
        const a = (i / 8) * Math.PI * 2;
        i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(r, 0);
      }
      add(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }), steel, 0, 0, -0.02);
      add(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 12), glowM, 0, 0, 0, Math.PI / 2);
      break;
    }
    case 'Kunai':
      for (let i = -1; i <= 1; i++) {
        const k = new THREE.Group();
        const part = (geo, m, y) => {
          const o = new THREE.Mesh(geo, m);
          o.position.y = y;
          o.castShadow = true;
          k.add(o);
          return o;
        };
        part(new THREE.OctahedronGeometry(0.1), steel, 0.3).scale.set(0.8, 2.6, 0.3);
        part(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), dark, -0.06);
        part(new THREE.TorusGeometry(0.06, 0.018, 4, 10), i ? gold : glowM, -0.25);
        k.rotation.z = i * 0.5;
        g.add(k);
      }
      break;
    case 'War Fan': {
      // an iron war fan, half open: ribs from a pivot, painted paper between them, a glowing rim
      const R = 0.62;
      const PY = -0.32;
      const paper = new THREE.MeshLambertMaterial({ color: 0x8a2f2a, flatShading: true, side: THREE.DoubleSide });
      add(new THREE.CircleGeometry(R, 14, Math.PI * 0.1, Math.PI * 0.8), paper, 0, PY, 0);
      add(new THREE.RingGeometry(R * 0.55, R * 0.6, 14, 1, Math.PI * 0.1, Math.PI * 0.8), gold, 0, PY, 0.01);
      add(new THREE.RingGeometry(R - 0.035, R + 0.02, 14, 1, Math.PI * 0.1, Math.PI * 0.8), glowM, 0, PY, 0.012);
      for (let i = 0; i <= 7; i++) {
        const a = Math.PI * 0.1 + (i / 7) * Math.PI * 0.8;
        add(new THREE.BoxGeometry(0.03, R, 0.03), dark, Math.cos(a) * R * 0.5, PY + Math.sin(a) * R * 0.5, 0.02, 0, 0, a - Math.PI / 2);
      }
      add(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 8), gold, 0, PY, 0.02, Math.PI / 2);
      add(new THREE.BoxGeometry(0.06, 0.22, 0.05), dark, 0, PY - 0.13);
      break;
    }
    case 'Spear': {
      // a long ash shaft with brass bands, a leaf-shaped head and a glowing pane set in it
      add(new THREE.CylinderGeometry(0.03, 0.038, 1.5, 6), wood, 0, -0.15);
      for (const y of [-0.55, 0.05]) add(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 6), gold, 0, y);
      add(new THREE.CylinderGeometry(0.05, 0.04, 0.1, 6), gold, 0, 0.62);
      add(new THREE.OctahedronGeometry(0.13), steel, 0, 0.86).scale.set(0.75, 2.1, 0.22);
      add(new THREE.BoxGeometry(0.06, 0.26, 0.05), glowM, 0, 0.84);
      add(new THREE.BoxGeometry(0.24, 0.035, 0.05), gold, 0, 0.67);
      add(new THREE.ConeGeometry(0.045, 0.1, 5), dark, 0, -0.95, 0, Math.PI);
      break;
    }
    default:
      add(new THREE.OctahedronGeometry(0.2), glowM);
  }
  return g;
}
