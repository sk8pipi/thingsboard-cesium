// 在 frontend 执行 node scripts/export-oilfield-tiles.cjs 重建原示例，使用 --expansion 仅生成新增油田。
const fs = require('node:fs');
const path = require('node:path');
const C = require('cesium');
const V = C.Cartesian3;

// 井口为 WGS84 椭球零高，测站为 [测深 m, 井斜度, 方位角]。尺寸、颜色和布置取自原 Demo 的静态几何定义。
const wellTemplates = [
  {
    id: 'INJ-01',
    kind: 'injection',
    lon: -113,
    lat: 38.3,
    survey: [
      [0, 0, 0],
      [500, 5, 30],
      [1000, 20, 30],
      [1500, 40, 30],
      [2000, 55, 30],
      [2500, 65, 30],
      [3000, 65, 30],
      [3300, 65, 30],
    ],
    ends: [80, 500, 1800, 3300],
    facilities: ['围栏', '井口装置', '配电变压器', '监控杆'],
  },
  {
    id: 'PROD-01',
    kind: 'production',
    lon: -112.997,
    lat: 38.3015,
    survey: [
      [0, 0, 0],
      [400, 8, 120],
      [900, 25, 120],
      [1400, 45, 120],
      [1900, 60, 125],
      [2400, 70, 125],
      [2900, 70, 125],
      [3200, 70, 125],
    ],
    ends: [80, 450, 1900, 3200],
    facilities: ['围栏', '井口装置', '游梁式抽油机', '三相分离器', '储油罐', '配电变压器', '监控杆', '管汇'],
  },
];
const casingStages = [
  ['导管', 0.508, '#8d6e63'],
  ['表层套管', 0.3397, '#fdd835'],
  ['技术套管', 0.2445, '#42a5f5'],
  ['油层套管', 0.1778, '#ef5350'],
];
// 外壳按演示尺度放大。相同测深的仪表在井轨迹两侧错开，方便分别选点。
const undergroundEquipment = {
  injection: [
    ['封隔器', 2600, 0, 62, 20, '#ab82ff'],
    ['配水器', 2800, 0, 48, 17, '#69d9ff'],
    ['井下压力计', 3000, -26, 37, 16, '#34ddb2'],
    ['井下温度计', 3000, 26, 37, 16, '#ff9864'],
  ],
  production: [
    ['电潜泵', 1500, 0, 76, 20, '#66b5ff'],
    ['动液面监测', 1200, 19, 38, 16, '#34ddb2'],
    ['井下压力计', 2700, -34, 37, 16, '#34ddb2'],
    ['井下温度计', 2700, 0, 37, 16, '#ff9864'],
    ['含水率监测', 2700, 34, 37, 16, '#bd9aff'],
  ],
};
const vertexFormat = C.VertexFormat.POSITION_AND_NORMAL;
const wellFrame = (well) => C.Transforms.eastNorthUpToFixedFrame(V.fromDegrees(well.lon, well.lat, 0));
const compose = (left, right) => C.Matrix4.multiplyTransformation(left, right, new C.Matrix4());
const alongX = C.Matrix3.fromRotationY(Math.PI / 2);

function cylinder(length, topRadius, bottomRadius) {
  return C.CylinderGeometry.createGeometry(
    new C.CylinderGeometry({ length, topRadius, bottomRadius, slices: 40, vertexFormat }),
  );
}

function surfaceParts(well, add, _axes, worldToRoot) {
  const toRoot = compose(worldToRoot, wellFrame(well));
  let facility;
  function part(center, geometry, color, rotation = C.Matrix3.IDENTITY) {
    const placement = C.Matrix4.fromRotationTranslation(rotation, center);
    add(well.id + ' ' + facility, color, 1, geometry, compose(toRoot, placement));
  }
  function box(e, n, u, de, dn, du, color, rotation) {
    part(
      new V(e, n, u),
      C.BoxGeometry.createGeometry(C.BoxGeometry.fromDimensions({ dimensions: new V(de, dn, du), vertexFormat })),
      color,
      rotation,
    );
  }
  function cyl(e, n, u, length, top, bottom, color, rotation) {
    part(new V(e, n, u), cylinder(length, top, bottom), color, rotation);
  }
  function sphere(e, n, u, r, color) {
    const mesh = C.EllipsoidGeometry.createGeometry(
      new C.EllipsoidGeometry({ radii: new V(r, r, r), stackPartitions: 24, slicePartitions: 32, vertexFormat }),
    );
    part(new V(e, n, u), mesh, color);
  }
  // 原页面以像素定义折线宽度。为支持深度拾取，把围栏横杆、拉杆和管汇导成米制实心细管。
  function rod(points, radius, color) {
    for (let i = 1; i < points.length; i++) {
      const start = V.fromArray(points[i - 1]),
        end = V.fromArray(points[i]);
      const axis = V.normalize(V.subtract(end, start, new V()), new V());
      const side = V.normalize(V.cross(V.mostOrthogonalAxis(axis, new V()), axis, new V()), new V());
      const forward = V.cross(axis, side, new V());
      const rotation = C.Matrix3.fromColumnMajorArray([
        side.x,
        side.y,
        side.z,
        forward.x,
        forward.y,
        forward.z,
        axis.x,
        axis.y,
        axis.z,
      ]);
      part(V.midpoint(start, end, new V()), cylinder(V.distance(start, end), radius, radius), color, rotation);
    }
  }
  const facilities = {
    围栏() {
      for (const [e, n] of [
        [-22, -14],
        [36, -14],
        [-22, 26],
        [36, 26],
        [-4, 26],
        [18, 26],
      ])
        cyl(e, n, 0.85, 1.7, 0.12, 0.12, '#90a4ae');
      rod(
        [
          [-22, -14, 1.7],
          [36, -14, 1.7],
          [36, 26, 1.7],
          [-22, 26, 1.7],
          [-22, -14, 1.7],
        ],
        0.065,
        '#90a4ae',
      );
    },
    井口装置() {
      cyl(0, 0, 0.25, 0.5, 1.3, 1.3, '#37474f');
      cyl(0, 0, 0.5, 0.6, 1.25, 1.25, '#455a64');
      cyl(0, 0, 1.3, 1.2, 0.7, 0.7, '#d32f2f');
      cyl(0, 0, 2.2, 0.8, 0.95, 0.95, '#d32f2f');
      for (const sign of [-1, 1]) {
        cyl(sign * 1.7, 0, 2.2, 1.7, 0.35, 0.35, '#d32f2f', alongX);
        cyl(sign * 2.6, 0, 2.2, 0.25, 0.5, 0.5, '#455a64', alongX);
      }
      cyl(0, 0, 3, 0.8, 0.5, 0.5, '#d32f2f');
      cyl(0, 0, 3.6, 0.25, 0.55, 0.55, '#455a64');
      sphere(0.8, 0.4, 2.7, 0.35, '#ffca28');
    },
    游梁式抽油机() {
      box(0, 9, 0.3, 5, 9, 0.6, '#546e7a');
      cyl(0, 6, 3.2, 6.4, 0.4, 0.5, '#455a64');
      for (const n of [3, 9])
        rod(
          [
            [0, n, 0.3],
            [0, 6, 6.4],
          ],
          0.095,
          '#455a64',
        );
      box(0, 6, 6.6, 1.2, 1, 0.7, '#37474f');
      const tilt = C.Matrix3.fromRotationX(C.Math.toRadians(-6));
      box(0, 6, 6.9, 0.5, 12, 0.5, '#546e7a', tilt);
      box(0, 0.2, 6.6, 1.3, 1, 1.6, '#455a64', tilt);
      cyl(0, 0.2, 6.2, 1.5, 0.7, 0.7, '#455a64');
      cyl(0, 0, 3.4, 6.4, 0.1, 0.1, '#263238');
      box(0, 0, 0.5, 0.7, 0.7, 0.3, '#37474f');
      box(0, 10, 1.2, 2, 2, 1.5, '#37474f');
      cyl(1.2, 10, 2.2, 0.4, 1.2, 1.2, '#455a64', alongX);
      cyl(3, 10, 0.9, 1.8, 0.7, 0.7, '#263238', alongX);
      rod(
        [
          [1.2, 10, 2.6],
          [0, 11.5, 6.5],
        ],
        0.08,
        '#37474f',
      );
    },
    三相分离器() {
      cyl(24, -8, 2, 10, 1.6, 1.6, '#78909c', alongX);
      for (const e of [19, 29]) sphere(e, -8, 2, 1.6, '#78909c');
      for (const e of [21, 27]) box(e, -8, 0.6, 1, 2.4, 1.2, '#455a64');
      cyl(24, -8, 3.9, 0.8, 0.2, 0.2, '#607d8b');
      cyl(25.6, -8, 2, 2.6, 0.1, 0.1, '#263238');
    },
    储油罐() {
      for (const e of [22, 31]) {
        cyl(e, 16, 3, 6, 2.8, 2.8, '#b0bec5');
        cyl(e, 16, 6.5, 1, 0.15, 2.8, '#90a4ae');
      }
    },
    配电变压器() {
      box(-14, -6, 1.4, 2.2, 1.8, 2.6, '#7e57c2');
      for (const e of [-15.3, -12.7]) box(e, -6, 1.4, 0.3, 1.6, 2.2, '#5e35b1');
    },
    监控杆() {
      cyl(-18, 14, 4, 8, 0.22, 0.22, '#90a4ae');
      box(-18, 14, 8.3, 1.3, 0.9, 0.8, '#263238');
    },
    管汇() {
      rod(
        [
          [0, 0, 1],
          [24, -8, 1.4],
        ],
        0.115,
        '#ef6c00',
      );
      rod(
        [
          [28, -8, 1.4],
          [26, 16, 1.4],
        ],
        0.115,
        '#ef6c00',
      );
    },
  };
  for (facility of well.facilities) facilities[facility]();
}

function undergroundParts(well, add, axes, worldToRoot) {
  const frame = wellFrame(well);
  const local = new V();
  const stations = well.survey.map(([md, inc, azi], index) => {
    if (index) {
      const direction = ([, inclination, azimuth]) => {
        const i = C.Math.toRadians(inclination),
          a = C.Math.toRadians(azimuth);
        return new V(Math.sin(i) * Math.sin(a), Math.sin(i) * Math.cos(a), -Math.cos(i));
      };
      const previous = well.survey[index - 1],
        a = direction(previous),
        b = direction([md, inc, azi]);
      const dogleg = Math.acos(C.Math.clamp(V.dot(a, b), -1, 1));
      const ratio = dogleg < 1e-9 ? 1 : (2 * Math.tan(dogleg / 2)) / dogleg;
      const step = V.multiplyByScalar(V.add(a, b, new V()), ((md - previous[0]) * ratio) / 2, new V());
      V.add(local, step, local);
    }
    return { md, world: C.Matrix4.multiplyByPoint(frame, local, new V()) };
  });
  axes.push({ well: well.id, positions: V.packArray(stations.map((station) => station.world)) });
  const metadata = { wellLongitude: well.lon, wellLatitude: well.lat, wellHeight: 0 };
  casingStages.forEach(([name, diameter, color], index) => {
    const end = well.ends[index],
      next = stations.findIndex((station) => station.md >= end);
    const before = stations[next - 1],
      after = stations[next];
    const positions = stations.slice(0, next).map((station) => station.world);
    positions.push(V.lerp(before.world, after.world, (end - before.md) / (after.md - before.md), new V()));
    const scaledRadius = (diameter / 2) * 4;
    for (const [part, partKind, radius, hex, alpha] of [
      [name, 'casing', scaledRadius, color, 1],
      [name + '水泥环', 'cement', scaledRadius * 1.25, '#90a4ae', 0.28],
    ]) {
      const shapePositions = Array.from(
        { length: 18 },
        (_, i) => new C.Cartesian2(radius * Math.cos((i * Math.PI) / 9), radius * Math.sin((i * Math.PI) / 9)),
      );
      // 使用与原 Cesium Entity 相同的扫掠算法、折点、截面分段和截断测深。
      // Cesium 会在扫掠过程中将输入点投影到椭球表面，必须复制坐标以保留测深。
      const geom = C.PolylineVolumeGeometry.createGeometry(
        new C.PolylineVolumeGeometry({
          polylinePositions: positions.map((position) => V.clone(position)),
          shapePositions,
          vertexFormat,
        }),
      );
      add(well.id + ' ' + part, hex, alpha, geom, worldToRoot, {
        partKind,
        ...metadata,
      });
    }
  });

  const up = C.Matrix4.multiplyByPointAsVector(frame, V.UNIT_Z, new V());
  for (const [name, md, side, length, radius, color] of undergroundEquipment[well.kind]) {
    const index = stations.findIndex((station) => station.md >= md);
    const before = stations[index - 1];
    const after = stations[index];
    const center = V.lerp(before.world, after.world, (md - before.md) / (after.md - before.md), new V());
    const along = V.normalize(V.subtract(after.world, before.world, new V()), new V());
    const lateral = V.normalize(V.cross(up, along, new V()), new V());
    const across = V.cross(along, lateral, new V());
    V.add(center, V.multiplyByScalar(lateral, side, new V()), center);
    const rotation = C.Matrix3.fromColumnMajorArray([
      ...V.pack(lateral, []),
      ...V.pack(across, []),
      ...V.pack(along, []),
    ]);
    const placement = compose(worldToRoot, C.Matrix4.fromRotationTranslation(rotation, center));
    add(well.id + ' ' + name, color, 1, cylinder(length, radius, radius), placement, {
      partKind: 'device',
      ...metadata,
    });
  }

  if (well.kind === 'production') {
    const bottom = stations[stations.length - 1].world;
    const rotation = C.Matrix4.getMatrix3(frame, new C.Matrix3());
    const placement = compose(worldToRoot, C.Matrix4.fromRotationTranslation(rotation, bottom));
    const block = C.BoxGeometry.createGeometry(
      C.BoxGeometry.fromDimensions({ dimensions: new V(950, 950, 60), vertexFormat }),
    );
    add(well.id + ' 储层示意', '#ff5722', 0.55, block, placement, { partKind: 'formation', ...metadata });
  }
}

function extent(values) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) throw Error('几何坐标无效');
    const k = i % 3;
    min[k] = Math.min(min[k], values[i]);
    max[k] = Math.max(max[k], values[i]);
  }
  return { min, max };
}

function generate(wells, layer, build) {
  const rootFrame = wellFrame(wells[0]);
  const worldToRoot = C.Matrix4.inverseTransformation(rootFrame, new C.Matrix4());
  const groups = new Map();
  const features = new Map();
  const axes = [];
  for (const well of wells)
    build(
      well,
      (name, color, alpha, geometry, transform, feature) => {
        if (!groups.has(name)) groups.set(name, new Map());
        if (feature && !features.has(name)) features.set(name, { id: features.size, ...feature });
        const materialParts = groups.get(name);
        if (!materialParts.has(color))
          materialParts.set(color, { color, alpha, positions: [], normals: [], indices: [] });
        const part = materialParts.get(color),
          offset = part.positions.length / 3;
        const positions = geometry.attributes.position.values,
          normals = geometry.attributes.normal.values;
        const point = new V(),
          normal = new V();
        for (let i = 0; i < positions.length; i += 3) {
          C.Matrix4.multiplyByPoint(transform, V.fromArray(positions, i, point), point);
          C.Matrix4.multiplyByPointAsVector(transform, V.fromArray(normals, i, normal), normal);
          // 瓦片节点是东、北、天轴，glTF 是 Y-up。Cesium 会在应用 root.transform 前作逆向变换。
          part.positions.push(point.x, point.z, -point.y);
          part.normals.push(normal.x, normal.z, -normal.y);
        }
        for (const index of geometry.indices) part.indices.push(offset + index);
      },
      axes,
      worldToRoot,
    );
  const gltf = {
    asset: { version: '2.0', generator: 'Oilfield demo exporter' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    materials: [],
    bufferViews: [],
    accessors: [],
    buffers: [],
  };
  const buffers = [],
    allMin = [Infinity, Infinity, Infinity],
    allMax = [-Infinity, -Infinity, -Infinity],
    materials = new Map();
  let bytes = 0;
  function writeBufferView(array, target) {
    const data = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const alignment = Math.max(4, array.BYTES_PER_ELEMENT);
    const before = (alignment - (bytes % alignment)) % alignment;
    if (before) {
      buffers.push(Buffer.alloc(before));
      bytes += before;
    }
    const view = gltf.bufferViews.push({ buffer: 0, byteOffset: bytes, byteLength: data.length, target }) - 1;
    const padding = (4 - (data.length % 4)) % 4;
    buffers.push(data, Buffer.alloc(padding));
    bytes += data.length + padding;
    return view;
  }
  function accessor(array, componentType, type, target, bounds) {
    const bufferView = writeBufferView(array, target);
    return (
      gltf.accessors.push({
        bufferView,
        componentType,
        count: type === 'VEC3' ? array.length / 3 : array.length,
        type,
        ...bounds,
      }) - 1
    );
  }
  function material(hex, alpha, emphasized) {
    const key = hex + '/' + alpha + (emphasized ? '/emphasis' : '');
    if (!materials.has(key)) {
      const rgb = C.Color.fromCssColorString(hex);
      const linear = [rgb.red, rgb.green, rgb.blue].map((v) =>
        v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
      );
      materials.set(
        key,
        gltf.materials.push({
          name: key,
          alphaMode: alpha < 1 ? 'BLEND' : 'OPAQUE',
          pbrMetallicRoughness: { baseColorFactor: [...linear, alpha], metallicFactor: 0, roughnessFactor: 0.7 },
          ...(emphasized ? { emissiveFactor: linear.map((value) => value * 0.55) } : {}),
        }) - 1,
      );
    }
    return materials.get(key);
  }
  let triangles = 0;
  for (const [name, parts] of groups) {
    const primitives = [];
    const feature = features.get(name);
    for (const part of parts.values()) {
      const points = Float32Array.from(part.positions),
        bounds = extent(points),
        normals = Float32Array.from(part.normals);
      if (
        !normals.every(Number.isFinite) ||
        !part.indices.every((i) => Number.isInteger(i) && i >= 0 && i < points.length / 3)
      )
        throw Error('无效网格 ' + name);
      const indices = points.length / 3 <= 65535 ? Uint16Array.from(part.indices) : Uint32Array.from(part.indices);
      for (let i = 0; i < 3; i++) {
        allMin[i] = Math.min(allMin[i], bounds.min[i]);
        allMax[i] = Math.max(allMax[i], bounds.max[i]);
      }
      const primitive = {
        attributes: {
          POSITION: accessor(points, 5126, 'VEC3', 34962, bounds),
          NORMAL: accessor(normals, 5126, 'VEC3', 34962),
        },
        indices: accessor(indices, indices.BYTES_PER_ELEMENT === 2 ? 5123 : 5125, 'SCALAR', 34963),
        material: material(part.color, part.alpha, feature?.partKind === 'device' || feature?.partKind === 'formation'),
      };
      if (feature) {
        // 同一三角形的三个顶点引用同一部件；FLOAT 标量符合 glTF 顶点属性的四字节对齐要求。
        const ids = new Float32Array(points.length / 3).fill(feature.id);
        primitive.attributes._FEATURE_ID_0 = accessor(ids, 5126, 'SCALAR', 34962);
        primitive.extensions = {
          EXT_mesh_features: { featureIds: [{ featureCount: 1, attribute: 0, propertyTable: 0 }] },
        };
      }
      primitives.push(primitive);
      triangles += indices.length / 3;
    }
    const mesh = gltf.meshes.push({ name, primitives }) - 1;
    gltf.scenes[0].nodes.push(gltf.nodes.push({ name, mesh }) - 1);
  }
  if (features.size) {
    const rows = [...features.values()];
    const kinds = rows.map((row) => Buffer.from(row.partKind, 'utf8'));
    const offsets = new Uint32Array(rows.length + 1);
    kinds.forEach((value, i) => {
      offsets[i + 1] = offsets[i] + value.length;
    });
    const schemaProperties = { partKind: { type: 'STRING', required: true } };
    const properties = {
      partKind: { values: writeBufferView(Buffer.concat(kinds)), stringOffsets: writeBufferView(offsets) },
    };
    for (const field of ['wellLongitude', 'wellLatitude', 'wellHeight']) {
      schemaProperties[field] = { type: 'SCALAR', componentType: 'FLOAT64', required: true };
      properties[field] = { values: writeBufferView(Float64Array.from(rows, (row) => row[field])) };
    }
    gltf.extensionsUsed = ['EXT_mesh_features', 'EXT_structural_metadata'];
    gltf.extensions = {
      EXT_structural_metadata: {
        schema: { id: 'oilfield', classes: { borePart: { properties: schemaProperties } } },
        propertyTables: [{ class: 'borePart', count: rows.length, properties }],
      },
    };
  }
  gltf.buffers.push({ byteLength: bytes });
  const json = Buffer.from(JSON.stringify(gltf), 'utf8'),
    jsonLength = Math.ceil(json.length / 4) * 4;
  const binary = Buffer.concat(buffers),
    glb = Buffer.alloc(28 + jsonLength + binary.length);
  glb.write('glTF');
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(jsonLength, 12);
  glb.write('JSON', 16);
  glb.fill(32, 20, 20 + jsonLength);
  json.copy(glb, 20);
  glb.writeUInt32LE(binary.length, 20 + jsonLength);
  glb.write('BIN\0', 24 + jsonLength);
  binary.copy(glb, 28 + jsonLength);
  const center = allMax.map((n, i) => (n + allMin[i]) / 2),
    half = allMax.map((n, i) => (n - allMin[i]) / 2 + 0.005);
  const box = [center[0], -center[2], center[1], half[0], 0, 0, 0, half[2], 0, 0, 0, half[1]];
  const tileset = {
    asset: { version: '1.1' },
    // 从空场景到完整场景的误差按模型直径估计。叶瓦片本身是全精度，误差为零。
    geometricError: 2 * Math.hypot(...half),
    root: {
      boundingVolume: { box },
      transform: C.Matrix4.toArray(rootFrame),
      geometricError: 0,
      refine: 'ADD',
      content: { uri: layer + '.glb' },
    },
  };
  if (axes.length) tileset.extras = { oilfieldBoreAxes: axes };
  return { glb, tileset, triangles, partCount: groups.size };
}

const publicDir = path.resolve(__dirname, '../public');
const layers = [
  ['surface', surfaceParts],
  ['underground', undergroundParts],
];

function save(fieldId, layer, { glb, tileset, triangles, partCount }) {
  const dir = path.join(publicDir, fieldId, layer);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, layer + '.glb'), glb);
  fs.writeFileSync(path.join(dir, 'tileset.json'), JSON.stringify(tileset, null, 2) + '\n');
  console.log(fieldId, layer, partCount + ' 个部件', triangles + ' 个三角形', glb.length + ' 字节');
}

function shiftedWells(number, east, north) {
  const frame = wellFrame(wellTemplates[0]);
  return wellTemplates.map((well) => {
    const shift = C.Matrix4.multiplyByPointAsVector(frame, new V(east, north, 0), new V());
    const world = V.add(V.fromDegrees(well.lon, well.lat), shift, new V());
    const position = C.Cartographic.fromCartesian(world);
    return {
      ...well,
      id: well.id.replace(/01$/, number),
      lon: C.Math.toDegrees(position.longitude),
      lat: C.Math.toDegrees(position.latitude),
    };
  });
}

// 使用同一局部东、北、天坐标系比较整个地下瓦片的包围盒。井轨迹、管柱及储层均处于盒内。
function fieldBounds(tileset, worldToReference) {
  const tileToReference = compose(worldToReference, C.Matrix4.fromArray(tileset.root.transform));
  const [cx, cy, cz, dx, , , , dy, , , , dz] = tileset.root.boundingVolume.box;
  const vertices = [];
  for (const x of [-dx, dx]) {
    for (const y of [-dy, dy]) {
      for (const z of [-dz, dz]) {
        const point = C.Matrix4.multiplyByPoint(tileToReference, new V(cx + x, cy + y, cz + z), new V());
        vertices.push(point.x, point.y, point.z);
      }
    }
  }
  return extent(vertices);
}

function generateExpansion() {
  const fields = [
    { id: 'oilfield-02', name: '二号油田', wells: shiftedWells('02', 2150, 4250) },
    { id: 'oilfield-03', name: '三号油田', wells: shiftedWells('03', 4950, 0) },
  ];
  const assets = fields.flatMap(({ id, name, wells }) =>
    layers.map(([layer, build]) => ({ id, name, layer, result: generate(wells, layer, build) })),
  );
  const original = JSON.parse(fs.readFileSync(path.join(publicDir, 'oilfield-demo/underground/tileset.json'), 'utf8'));
  const worldToReference = C.Matrix4.inverseTransformation(wellFrame(wellTemplates[0]), new C.Matrix4());
  const bounds = [
    original,
    ...assets.filter(({ layer }) => layer === 'underground').map(({ result }) => result.tileset),
  ].map((tileset) => fieldBounds(tileset, worldToReference));
  for (let i = 0; i < bounds.length; i++) {
    for (let j = i + 1; j < bounds.length; j++) {
      const a = bounds[i];
      const b = bounds[j];
      if (!a.min.some((min, axis) => min > b.max[axis] || b.min[axis] > a.max[axis])) {
        throw new Error(`油田 ${i + 1} 和 ${j + 1} 的地下包围盒重叠`);
      }
    }
  }
  for (const { id, layer, result } of assets) save(id, layer, result);
  const models = assets.map(({ id, name, layer }) => ({
    id: `${id}-${layer}`,
    name: `${name}${layer === 'surface' ? '地上设备' : '地下井身'}`,
    type: '3d-tiles',
    source: 'url',
    url: `./${id}/${layer}/tileset.json`,
    positioning: 'tileset',
    layer,
  }));
  const configuration = {
    format: 'thingsboard-cesium-page',
    version: 1,
    resources: { mode: 'add', globeOnly: false, models },
  };
  fs.writeFileSync(path.join(publicDir, 'oilfield-expansion.json'), JSON.stringify(configuration, null, 2) + '\n');
}

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--expansion') generateExpansion();
else if (args.length === 0) {
  for (const [layer, build] of layers) save('oilfield-demo', layer, generate(wellTemplates, layer, build));
} else throw new Error('用法：node scripts/export-oilfield-tiles.cjs [--expansion]');
