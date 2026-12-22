import * as T from "./assets/three.module.js";
function parted(body, head) {
  const hair = new T.Group(),
    points = [],
    colors = [],
    strands = [],
    idx = [],
    vec = T.Vector3;
  let seed = 921;
  const r = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function lock(path, w, h, axis = [1, 0, 0], taper = 0.993) {
    const steps = 24,
      ring = 12,
      offset = points.length / 3;
    const v = path.map((a) => new vec(...a)),
      noise = Array.from({ length: ring }, () => 0.62 + r() * 0.86),
      shade = 0.5 + 0.85 * r();
    let U = new vec(...axis);
    function sample(t) {
      const k = Math.min(v.length - 2, Math.floor(t * (v.length - 1))),
        x = t * (v.length - 1) - k;
      const a = v[Math.max(0, k - 1)],
        b = v[k],
        c = v[k + 1],
        d = v[Math.min(k + 2, v.length - 1)];
      return new vec()
        .addScaledVector(a, -0.5 * x * (1 - x) ** 2)
        .addScaledVector(b, 1 - 2.5 * x * x + 1.5 * x ** 3)
        .addScaledVector(c, 0.5 * x + 2 * x * x - 1.5 * x ** 3)
        .addScaledVector(d, -0.5 * x * x * (1 - x));
    }
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        P = sample(t),
        D = sample(Math.min(1, t + 0.002))
          .sub(sample(Math.max(0, t - 0.002)))
          .normalize();
      U.addScaledVector(D, -U.dot(D)).normalize();
      const N = D.clone().cross(U).normalize(),
        amp =
          (1 - taper * t ** 2.6) *
          (0.12 + 0.88 * Math.sin(Math.min(t * 6, 1.57)));
      for (let k = 0; k < ring; k++) {
        let a = (k * 2 * Math.PI) / ring,
          z = noise[k],
          col = shade * z;
        const pt = P.clone()
          .addScaledVector(U, Math.cos(a) * w * amp)
          .addScaledVector(N, Math.sin(a) * h * amp * (0.91 + z * 0.1));
        points.push(...pt.multiplyScalar(0.001).toArray());
        colors.push(0.014 * col, 0.0102 * col, 0.009 * col);
        strands.push(D.x,D.y,D.z);
        const b = offset + j * ring,
          l = (k + 1) % ring;
        if (j)
          idx.push(
            b + k - ring,
            b + l - ring,
            b + k,
            b + l - ring,
            b + l,
            b + k,
          );
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 52; j++) {
      const t = j / 51,
        a = t * 1.54,
        x = Math.sin(a),
        y = Math.cos(a);
      lock(
        [
          [10 + s * 40 * x, 1776 - 60 * t, 104],
          [9 + s * 66 * x, 1748 + 56 * y - 25 * t, 122 - 14 * t],
          [s * 86 * x, 1696 + 122 * y + 2 * Math.sin(12 * a), 67],
          [s * 90 * x, 1692 + 116 * y, -8],
          [s * 63 * x, 1698 + 71 * y, -57],
          [s * 8 * x, 1722 + 9 * y, -89],
        ],
        7 + r() * 4,
        3 + r() * 4,
        [s * y, -x, 0],
        0.34,
      );
    }
    for (let j = 0; j < 19; j++) {
      let t = j / 18;
      lock(
        [
          [s * (22 + 33 * t), 1730, 20],
          [s * (34 + 46 * t), 1710, -40 + 50 * t],
          [s * (37 + 44 * t), 1665, -53 + 48 * t],
          [s * (30 + 46 * t), 1600 + 24 * t, -48 + 57 * t],
          [s * (26 + 62 * t), 1548 + 47 * r(), -73 + 70 * t],
        ],
        11,
        13,
        [1, 0, 0.5 * s],
      );
    }
    for (let i = 0; i < 9; i++) {
      let t = i / 8;
      lock(
        [
          [s * 52, 1762, 85],
          [s * 73, 1734, 102],
          [s * (73 + 8 * t), 1694, 102 - 20 * t],
          [s * (77 + 5 * t), 1656 + 10 * t, 94 - 15 * t],
          [s * (68 + 13 * t), 1616 + 34 * r(), 100 - 12 * t],
        ],
        7,
        5,
        [0, 0, 1],
      );
    }
  }
  for (let i = 0; i < 42; i++) {
    const t = i / 41;
    lock(
      [
        [-3 - 21 * t, 1796, 62],
        [-15 - 37 * t, 1793 - 7 * t, 128 - 12 * t],
        [-43 - 31 * t, 1750 + 4 * t, 149 - 30 * t],
        [-53 - 29 * t, 1697 + 8 * t, 147 - 41 * t],
        [-46 - 35 * t, 1640 + 23 * r(), 157 - 46 * t],
      ],
      5 + r() * 4,
      3 + r() * 3,
      [1, 1, 0],
    );
  }
  for (let i = 0; i < 33; i++) {
    let t = i / 32;
    lock(
      [
        [8 + 6 * t, 1793, 45],
        [23 + 27 * t, 1797 - 8 * t, 133 - 20 * t],
        [44 + 29 * t, 1753, 148 - 29 * t],
        [54 + 26 * t, 1699, 146 - 42 * t],
        [46 + 34 * t, 1641 + 25 * r(), 155 - 49 * t],
      ],
      6 + r() * 4,
      3 + r() * 3,
      [1, -1, 0],
    );
  }
  for (let i = 0; i < 26; i++) {
    let a = i * 2.4,
      x = Math.cos(a),
      y = Math.sin(a);
    lock(
      [
        [x * 13, 1724 + 13 * y, -59],
        [x * 13, 1724 + 15 * y, -91],
        [x * 24, 1718 + 23 * y, -116],
        [x * 31, 1657 + 20 * y, -118 + 19 * y],
        [x * 34, 1571 + r() * 54, -130 + 28 * y],
      ],
      9,
      9,
    );
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 28; i++) {
      let t = i / 27;
      lock(
        [
          [sign * 44 * t, 1735 + 11 * Math.sin(2.9 * t), 154 - 10 * t],
          [
            sign * (2 + 44 * t),
            1743 + 9 * Math.sin(2.9 * t) + 2 * r(),
            163 - 12 * t,
          ],
          [sign * (1 + 48 * t), 1763, 158 - 18 * t],
          [sign * (1 + 48 * t), 1790 - 11 * t, 130 - 13 * t],
          [sign * (2 + 47 * t), 1804 - 16 * t, 93],
          [sign * (3 + 38 * t), 1782, 58],
        ],
        5,
        5,
        [1, 0, 0],
      );
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    "position",
    new T.BufferAttribute(new Float32Array(points), 3),
  );
  geo.setAttribute("color", new T.BufferAttribute(new Float32Array(colors), 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.setAttribute("strand",new T.Float32BufferAttribute(strands,3));
  const fiber=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.69});
  // An elongated sheen follows each curved lock, without a texture lookup.
  fiber.onBeforeCompile=shader=>{
    shader.vertexShader="attribute vec3 strand; varying vec3 fiberDir;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\n fiberDir=normalMatrix*strand;");
    shader.fragmentShader="varying vec3 fiberDir;\n"+shader.fragmentShader.replace(
      "#include <lights_fragment_end>",`#include <lights_fragment_end>
        vec3 halfDir=normalize(normalize(vViewPosition)+normalize((viewMatrix*vec4(-.55,.76,.49,0.)).xyz));
        float slope=dot(normalize(fiberDir),halfDir)+.13;
        float band=exp(-24.*slope*slope)*max(0.,dot(normal,halfDir));
        reflectedLight.directSpecular=reflectedLight.directSpecular*.53+vec3(.041,.034,.031)*band;
      `);
  };
  hair.add(new T.Mesh(geo,fiber));
  for (let i = 0; i < 4; i++) {
    const band = new T.Mesh(
      new T.SphereGeometry(0.027, 32, 16),
      new T.MeshStandardMaterial({
        color: i === 1 ? 0xb9985e : 0x862f22,
        roughness: 0.55,
      }),
    );
    band.position.set(0, 1.724, -0.083 - 0.004 * i);
    band.scale.z = 0.18;
    hair.add(band);
  }
  body.add(hair);
  hair.applyMatrix4(body.matrixWorld.clone().invert());
  head.attach(hair);
  return hair;
}

function seal(positions, mesh) {
  const v = new T.Vector3(),
    inv = mesh.matrixWorld.clone().invert(),
    out = positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    v.fromArray(positions, i)
      .applyMatrix4(mesh.matrixWorld)
      .multiplyScalar(1000);
    const { x, y, z } = v,
      u = Math.abs(x),
      d = y - 1612;
    if (Math.abs(d) > 18 || z < 123 || u > 38) continue;
    const w =
      (1 - T.MathUtils.smoothstep(u, 24, 37)) *
      T.MathUtils.smoothstep(z, 123, 145) *
      (1 - T.MathUtils.smoothstep(Math.abs(d), 5, 17));
    const offset = 3.0 * T.MathUtils.smoothstep(u, 4, 26);
    const lip = d - offset;
    const compressed = Math.sign(lip) * Math.max(0, Math.abs(lip) - 1.75);
    v.y +=
      w * (1612 + compressed - 1.65 * T.MathUtils.smoothstep(u, 16, 27) - y);
    v.z -= w * 0.5;
    v.multiplyScalar(0.001).applyMatrix4(inv).toArray(out, i);
  }
  return out;
}

function sculpt(positions, mesh, eyeVertex) {
  const v = new T.Vector3(),
    inv = mesh.matrixWorld.clone().invert(),
    fresh = positions.slice();
  for (let j = 0; j < positions.length / 3; j++) {
    v.fromArray(positions, 3 * j)
      .applyMatrix4(mesh.matrixWorld)
      .multiplyScalar(1000);
    const { x, y, z } = v,
      u = Math.abs(x),
      front = T.MathUtils.smoothstep(z, 92, 148);
    if (y < 1540 || y > 1765 || eyeVertex(j)) continue;
    const fall = (a, b) => Math.exp(-((a / b) ** 2));
    const cheek = fall(y - 1617, 30) * T.MathUtils.smoothstep(u, 27, 59);
    v.x *=
      1 -
      0.078 * cheek -
      0.075 * fall(y - 1574, 19) * T.MathUtils.smoothstep(u, 8, 32) -
      0.07 * fall(y - 1645, 16) * fall(u - 15, 9) * front;
    v.z +=
      front *
      (5.2 * fall(x, 10) * fall(y - 1659, 32) +
        3.3 * fall(y - 1694, 8) * fall(u - 26, 20) -
        3.2 * cheek +
        3 * fall(y - 1577, 18) * fall(x, 20));
    v.y +=
      front *
      (fall(y - 1684, 13) *
        fall(u - 32, 21) *
        ((u - 31) * 0.16 - (y - 1684) * 0.15) +
        fall(y - 1612, 11) *
          (0.8 * T.MathUtils.smoothstep(u, 6, 25) - 0.14 * (y - 1612)));
    v.multiplyScalar(0.001)
      .applyMatrix4(inv)
      .toArray(fresh, j * 3);
  }
  return fresh;
}

export async function loadPortrait() {
  const response = await fetch("assets/coach-v3.bin");
  if (!response.ok) throw Error("Missing portrait texture");
  const url = URL.createObjectURL(
    new Blob([await response.arrayBuffer()], { type: "image/webp" }),
  );
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  const texture = new T.Texture(image);
  texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function addWarrior(body, mesh, skin, texture, blink={value:0}) {
  const head = mesh.skeleton.bones.find((b) => b.name === "head");
  const geo = mesh.geometry,
    pos = geo.attributes.position,
    indices = geo.index.array;
  // Each eyeball is a separate connected component of the bundled athlete.
  const parent = Array.from({ length: pos.count }, (_, i) => i);
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < indices.length; i += 3)
    for (let j = 1; j <= 2; j++)
      parent[root(indices[i + j])] = root(indices[i]);
  const isEye = (i) => [2243, 13088].includes(root(i));
  for (let i = 0; i < indices.length; i += 3)
    if (isEye(indices[i]))
      [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  geo.index.needsUpdate = true;
  const uv = new Float32Array(pos.count * 3),
    inv = mesh.matrixWorld.clone().invert(),
    v = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
      .applyMatrix4(mesh.matrixWorld)
      .multiplyScalar(1000);
    const { x, y, z } = v,
      u = Math.abs(x);
    if (y < 1490) continue;
    const eye = isEye(i);
    uv.set(
      [
        ((x + 102) * 5) / 1024,
        1 - ((1810 - (eye ? y - 159 : y)) * 5) / 1536,
        eye
          ? 1
          : T.MathUtils.smoothstep(y, 1550, 1570) *
            T.MathUtils.smoothstep(z, 32, 95),
      ],
      i * 3,
    );
    const jaw =
      T.MathUtils.smoothstep(y, 1550, 1585) *
      (1 - T.MathUtils.smoothstep(y, 1585, 1654));
    v.x *=
      1 +
      0.081 * jaw * T.MathUtils.smoothstep(u, 14, 60) -
      0.055 * T.MathUtils.smoothstep(u, 72, 90);
    v.z +=
      jaw * T.MathUtils.smoothstep(z, 115, 155) * 3.4 -
      T.MathUtils.smoothstep(y, 1628, 1645) *
        (1 - T.MathUtils.smoothstep(y, 1645, 1685)) *
        T.MathUtils.smoothstep(z, 162, 179) *
        2;
    v.y +=
      T.MathUtils.smoothstep(u, 7, 27) *
      (1 - T.MathUtils.smoothstep(u, 27, 40)) *
      T.MathUtils.smoothstep(z, 136, 157) *
      Math.exp(-(((y - 1612) / 11) ** 2)) *
      1.9;
    v.multiplyScalar(0.001).applyMatrix4(inv);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.array.set(seal(sculpt(pos.array, mesh, isEye), mesh));
  pos.needsUpdate = true;
  geo.setAttribute("portrait", new T.BufferAttribute(uv, 3));
  parted(body, head);
  const eyes = new T.Group();
  for (let side of [-1, 1]) {
    const sphere = new T.SphereGeometry(0.0154, 40, 24),
      coords = sphere.attributes.uv;
    for (let i = 0; i < coords.count; i++) {
      v.fromBufferAttribute(sphere.attributes.position, i).multiplyScalar(1000);
      coords.setXY(
        i,
        ((side * 31 + v.x + side * 1.36 + 102) * 5) / 1024,
        1 - ((285 - v.y + 1.38) * 5) / 1536,
      );
    }
    const eye = new T.Mesh(
      sphere,
      new T.MeshStandardMaterial({ map: texture, roughness: 0.45 }),
    );
    // Sweep lids across the curved globe in eye-local coordinates. Keep the
    // iris fixed and leave the face, closed lips and brows untouched.
    eye.material.onBeforeCompile = shader => {
      shader.uniforms.closure=blink;
      shader.uniforms.lidColor={value:new T.Color(skin)};
      shader.vertexShader='varying vec3 globe;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n globe=position/.0154;');
      shader.fragmentShader='varying vec3 globe; uniform float closure; uniform vec3 lidColor;\n'+
        shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          float seam=-.13+.17*globe.x*globe.x;
          float d=globe.y-seam;
          float gap=(1.-closure)*(.87-.35*globe.x*globe.x);
          float edge=max(d-gap,-d-.57*gap);
          float cover=smoothstep(-.045,.01,edge)*smoothstep(.0,.2,closure);
          float crease=1.-smoothstep(.0,.095,abs(edge));
          diffuseColor.rgb=mix(diffuseColor.rgb,lidColor*(.78-.58*crease),cover);
        `);
    };
    eye.position.set(side * 0.032, 1.684, 0.1352);
    eyes.add(eye);
  }
  body.add(eyes);
  eyes.applyMatrix4(body.matrixWorld.clone().invert());
  head.attach(eyes);
  const tint = new T.Color(skin),
    base = new T.Color(0xbd8d73);
  const factor = new T.Vector3(
    tint.r / base.r,
    tint.g / base.g,
    tint.b / base.b,
  );
  const material = mesh.material,
    compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "-warrior";
  material.onBeforeCompile = (shader) => {
    compile(shader);
    shader.uniforms.coachMap = { value: texture };
    shader.uniforms.coachTint = { value: factor };
    shader.vertexShader =
      "attribute vec3 portrait; varying vec3 vFace;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFace=portrait;",
      );
    shader.fragmentShader =
      "uniform sampler2D coachMap; uniform vec3 coachTint; varying vec3 vFace;\n" +
      shader.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
    diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(coachMap,vFace.xy).rgb*coachTint,vFace.z);`,
      );
  };
  return texture;
}
