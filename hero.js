import * as THREE from './vendor/three.module.min.js';

const mat = (color, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness });

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// A limb hangs from its pivot, so rotating the returned group swings it.
function limb(radius, length, material, x, y, z) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  pivot.add(mesh(new THREE.CapsuleGeometry(radius, length, 8, 20), material, 0, -length / 2, 0));
  return pivot;
}

// The photo is only gently curved and is unlit, so the likeness stays true.
// Both photos share one canvas shape with the eyes in the same place.
function head(texture, wrapped) {
  const g = new THREE.Group();
  const h = 2.05, w = h * texture.image.width / texture.image.height;
  const face = new THREE.PlaneGeometry(w, h, 32, 32);
  const p = face.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = (p.getX(i) / (w / 2)) ** 2 + (p.getY(i) / (h / 2)) ** 2;
    p.setZ(i, 0.24 * Math.sqrt(Math.max(0, 1 - r)));
  }
  g.add(mesh(face, new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.3 })));
  // The back of the head stays inside the photo's outline, so it never shows from the front.
  const hair = mat(0x17130f, 0.95);
  const back = mesh(new THREE.SphereGeometry(1, 32, 24, Math.PI, Math.PI), hair, -0.03, 0.02, 0.05);
  back.scale.set(0.52, 0.7, 0.55);
  const jaw = mesh(new THREE.SphereGeometry(1, 28, 20, Math.PI, Math.PI), mat(0xb07a58), -0.03, -0.3, 0.1);
  jaw.scale.set(0.47, 0.5, 0.48);
  g.add(back, jaw);
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, up = (i / 40) * 1.4 - 0.5, ring = Math.sqrt(1 - up * up);
    g.add(mesh(new THREE.SphereGeometry(0.12, 12, 10), hair, Math.cos(a) * ring * 0.42 - 0.03, up * 0.56 + 0.04, -Math.abs(Math.sin(a)) * ring * 0.5 - 0.02));
  }
  if (wrapped) {
    const band = mesh(new THREE.CylinderGeometry(0.98, 1, 0.42, 32, 1, true, Math.PI / 2, Math.PI), mat(0xe9e4da, 1), -0.03, 0.3, 0);
    band.material.side = THREE.DoubleSide;
    band.scale.set(0.54, 1, 0.66);
    g.add(band);
  }
  return g;
}

export async function buildHero() {
  const loader = new THREE.TextureLoader();
  const [normal, hurt] = await Promise.all(['normal', 'hurt'].map(n => loader.loadAsync(`assets/${n}.png`)));
  for (const t of [normal, hurt]) t.colorSpace = THREE.SRGBColorSpace;

  const hoodie = mat(0xe8bf4a), trim = mat(0xc99a2b), joggers = mat(0x2b3147), skin = mat(0xc08a68), white = mat(0xf6f3ea), sole = mat(0xff6b4a);
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);

  const torso = mesh(new THREE.CapsuleGeometry(0.4, 0.24, 12, 28), hoodie, 0, 1.22, 0);
  torso.scale.set(1.2, 1, 0.95);
  body.add(torso);
  const hem = mesh(new THREE.TorusGeometry(0.345, 0.075, 12, 32), trim, 0, 0.88, 0);
  hem.rotation.x = Math.PI / 2; hem.scale.set(1.2, 0.97, 1);
  const hood = mesh(new THREE.TorusGeometry(0.31, 0.13, 14, 32), hoodie, 0, 1.55, -0.08);
  hood.rotation.x = Math.PI / 2 - 0.25;
  const pocket = mesh(new THREE.CapsuleGeometry(0.11, 0.24, 8, 16), trim, 0, 1.08, 0.37);
  pocket.rotation.z = Math.PI / 2; pocket.scale.z = 0.45;
  const hips = mesh(new THREE.SphereGeometry(0.36, 24, 16), joggers, 0, 0.77, 0);
  hips.scale.set(1.18, 0.55, 0.95);
  const throat = mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.5, 20), skin, 0, 1.75, -0.08);
  body.add(hem, hood, pocket, hips, throat);
  for (const x of [-0.1, 0.1]) {
    body.add(mesh(new THREE.CapsuleGeometry(0.017, 0.2, 4, 8), white, x, 1.36, 0.385));
  }

  const pack = mesh(new THREE.CapsuleGeometry(0.27, 0.22, 10, 20), mat(0x2f9c8f), 0, 1.2, -0.45);
  pack.scale.z = 0.7;
  body.add(pack);
  const arms = [-1, 1].map(side => {
    const a = limb(0.15, 0.3, hoodie, side * 0.48, 1.42, 0);
    a.add(mesh(new THREE.SphereGeometry(0.19, 20, 16), skin, 0, -0.5, 0));
    body.add(a);
    return a;
  });
  const legs = [-1, 1].map(side => {
    const l = limb(0.19, 0.16, joggers, side * 0.23, 0.55, 0);
    const shoe = mesh(new THREE.SphereGeometry(0.25, 20, 14), white, 0, -0.33, 0.1);
    shoe.scale.set(0.85, 0.6, 1.3);
    const s = mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.07, 24), sole, 0, -0.46, 0.1);
    s.scale.set(0.88, 1, 1.32);
    l.add(shoe, s);
    root.add(l);
    return l;
  });

  const heads = { normal: head(normal, false), hurt: head(hurt, true) };
  const neck = new THREE.Group();
  neck.position.set(0, 2.57, 0.08);
  neck.add(heads.normal, heads.hurt);
  body.add(neck);

  return {
    group: root,
    // Turns only the head, so the face can look at the player while the body runs sideways.
    turnHead(angle) { neck.rotation.y = angle; },
    setHurt(on) { heads.normal.visible = !on; heads.hurt.visible = on; },
    pose(name, t) {
      const s = Math.sin(t * 11);
      const run = name === 'run', jump = name === 'jump';
      legs[0].rotation.x = jump ? -0.9 : run ? s * 0.95 : 0;
      legs[1].rotation.x = jump ? 0.55 : run ? -s * 0.95 : 0;
      arms[0].rotation.set(jump ? -2.7 : run ? -s * 1.1 : 0, 0, jump ? -0.25 : -0.22);
      arms[1].rotation.set(jump ? 0.5 : run ? s * 1.1 : 0, 0, jump ? 0.7 : 0.22);
      body.rotation.x = run ? 0.13 : 0;
      body.position.y = -0.22 + (run ? Math.abs(s) * 0.06 : jump ? 0.05 : Math.sin(t * 2.4) * 0.015);
      neck.rotation.z = run ? s * 0.04 : Math.sin(t * 1.2) * 0.025;
    },
  };
}
