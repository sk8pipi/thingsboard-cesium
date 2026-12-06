// 运行：在 frontend 执行 node tests/mapUndergroundWebgl.cjs。可用 CHROME_PATH 指定 Chrome 或 Edge。
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { compileScript, parse } = require('@vue/compiler-sfc');
const Cesium = require('cesium');
const esbuild = require(require.resolve('esbuild', { paths: [path.dirname(require.resolve('vite'))] }));
const frontend = path.resolve(__dirname, '..');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 此函数与真实 SFC 一同打包，在浏览器的 WebGL2 场景中执行。
async function checkMap(Component, Vue, C) {
  function check(condition, message) {
    if (!condition) throw new Error(message);
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(predicate, message) {
    for (let i = 0; i < 120; i++) {
      if (predicate()) return;
      await wait(50);
    }
    throw new Error(message);
  }
  const component = Vue.ref();
  let status = {},
    empty = true,
    picks = 0;
  const model = (id, layer) => ({
    id,
    name: id,
    type: '3d-tiles',
    source: 'url',
    url: '/' + id + '.json',
    positioning: 'tileset',
    layer,
    scopeAssetId: 'A',
  });
  const well = { id: 'w', name: '注水井', scopeAssetId: 'A', longitude: 110, latitude: 34, height: 100, depth: 1300 };
  const device = {
    id: 'p',
    type: 'sensor',
    entityId: 'point',
    name: '地上压力表',
    entityName: '地上压力表',
    positionSource: 'device',
    heightMode: 'absolute',
    longitude: 110,
    latitude: 34,
    height: 120,
  };
  const state = Vue.reactive({
    sceneModels: [model('surface', 'surface'), model('below', 'underground'), model('missing', 'underground')],
    underground: false,
    undergroundView: { enabled: true, opacity: 0.18, wells: [well] },
    undergroundAssetIds: null,
    sensorPoints: [device],
    mode: 'default',
  });
  const app = Vue.createApp({
    setup: () => () =>
      Vue.h(Component, {
        ...state,
        ref: component,
        onResourceStatus: (value) => (status = value),
        onUndergroundEmpty: (value) => (empty = value),
        onMapClick: () => picks++,
      }),
  });
  app.mount('#map');
  try {
    await until(
      () => status.surface === 'ready' && status.below === 'ready' && status.missing === 'failed',
      '模型就绪和 404 错误状态',
    );
    await until(() => component.value?.getPointEntity('p'), '已确认设备点位');
    const viewer = component.value.getViewer();
    check(viewer.scene.context.webgl2, 'WebGL2 初始化');
    const failures = [];
    viewer.scene.renderError.addEventListener((scene, error) => failures.push(String(error)));
    function findTileset(id) {
      const collection = viewer.scene.primitives;
      for (let i = 0; i < collection.length; i++) {
        const item = collection.get(i);
        if (item instanceof C.Cesium3DTileset && item.resource.url.endsWith('/' + id + '.json')) return item;
      }
    }
    const surface = findTileset('surface'),
      below = findTileset('below');
    check(surface?.show && below && !below.show, '初始模型显隐');
    check(C.Matrix4.equals(surface.modelMatrix, C.Matrix4.IDENTITY), '资源自带地理定位');
    const devicePosition = () => component.value.getPointEntity('p').position.getValue(viewer.clock.currentTime);
    const originalDevice = C.Cartesian3.clone(devicePosition());
    viewer.camera.cancelFlight();
    viewer.camera.setView({
      destination: C.Cartesian3.fromDegrees(110.1, 34.2, 8500),
      orientation: { heading: 0.3, pitch: -0.8, roll: 0.2 },
    });
    viewer.camera.flyTo({ destination: C.Cartesian3.fromDegrees(112, 33.5, 5000), duration: 8 });
    await wait(180);
    const cameraState = () => [viewer.camera.positionWC, viewer.camera.directionWC, viewer.camera.upWC];
    const originalCamera = cameraState().map((x) => C.Cartesian3.clone(x));
    const restored = () => cameraState().every((value, i) => C.Cartesian3.distance(value, originalCamera[i]) < 0.00001);
    state.sceneModels.push(model('slow', 'underground'));
    state.undergroundAssetIds = ['A'];
    state.underground = true;
    await Vue.nextTick();
    check(surface.show && below.show && viewer.scene.globe.translucency.enabled, '进入地下并保留地表模型');
    check(!empty && document.body.textContent.includes('模型加载失败：missing'), '缺失资源提示');
    const rectangle = viewer.scene.globe.translucency.rectangle;
    check(
      rectangle.width < 0.1 && C.Rectangle.contains(rectangle, C.Cartographic.fromDegrees(110, 34)),
      '局部透明范围',
    );
    const wells = viewer.dataSources.getByName('underground-wells')[0];
    check(wells.entities.values.length === 3, '示意井筒及井口井深标签');
    state.undergroundAssetIds = ['B'];
    await Vue.nextTick();
    check(
      surface.show && !below.show && !viewer.scene.globe.translucency.enabled && !wells.entities.values.length,
      '空资产清理',
    );
    check(
      empty &&
        document.body.textContent.includes('当前资产暂无地下内容') &&
        !document.body.textContent.includes('missing'),
      '空资产提示和失败隔离',
    );
    state.undergroundAssetIds = ['A'];
    state.mode = 'pickPoint';
    await Vue.nextTick();
    const canvas = viewer.scene.canvas,
      rect = canvas.getBoundingClientRect();
    for (const type of ['pointerdown', 'pointerup'])
      canvas.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 1,
          pointerType: 'mouse',
          clientX: rect.width / 2,
          clientY: rect.height / 2,
          bubbles: true,
          button: 0,
        }),
      );
    await wait(100);
    check(!picks, '地下禁止选点');
    state.underground = false;
    await Vue.nextTick();
    check(restored(), '返回进入前的飞行中相机位置和方向');
    check(
      viewer.scene.globe.depthTestAgainstTerrain &&
        viewer.scene.screenSpaceCameraController.enableCollisionDetection &&
        !viewer.scene.globe.translucency.enabled,
      '还原地表渲染参数',
    );
    await until(() => status.slow === 'ready', '迟到的地下资源状态');
    await wait(120);
    check(restored() && !findTileset('slow').show, '迟到模型不能干扰地表视角');
    check(
      findTileset('surface') === surface && C.Cartesian3.distance(originalDevice, devicePosition()) === 0,
      '保留地上模型实例与正式设备位置',
    );
    check(!failures.length, 'Cesium 渲染异常 ' + failures.join(', '));
  } finally {
    app.unmount();
  }
}

// 使用浏览器 File API 驱动实际页面设置表单，验证导入发生在确认预览之后。
async function checkPageSettings(Panel, Vue, initial) {
  const container = document.createElement('div');
  document.body.append(container);
  const state = Vue.reactive(initial);
  const app = Vue.createApp(() =>
    Vue.h(Panel, {
      modelValue: state.topBar,
      scene: state.scene,
      underground: false,
      statuses: {},
      checkDraft() {},
      'onUpdate:modelValue': (value) => {
        state.topBar = value;
      },
      'onUpdate:scene': (value) => {
        state.scene = value;
      },
    }),
  );
  app.mount(container);
  function click(text) {
    const button = [...container.querySelectorAll('button')].find((el) => el.textContent.trim() === text);
    if (!button) throw Error('未找到按钮 ' + text);
    button.click();
  }
  try {
    const link = container.querySelector('a[download="油田场景配置.json"]');
    const download = await fetch(link.href);
    if (!download.ok || (await download.json()).format !== 'thingsboard-cesium-page')
      throw Error('油田配置下载链接未使用前端部署路径');
    const underground = {
      enabled: true,
      opacity: 0.3,
      wells: [{ id: 'test', name: '预览井', longitude: 110, latitude: 34, height: 5, depth: 800 }],
    };
    const data = {
      format: 'thingsboard-cesium-page',
      version: 1,
      underground,
      buttons: [{ id: 'overview', region: 'map', visible: true, label: '不应导入', order: 1 }],
    };
    const input = container.querySelector('input[accept*=".json"]');
    const fileList = new DataTransfer();
    fileList.items.add(new File([JSON.stringify(data)], '现场配置.json', { type: 'application/json' }));
    input.files = fileList.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 80 && !container.textContent.includes('现场配置.json'); i++)
      await new Promise((resolve) => setTimeout(resolve, 20));
    if (state.scene.underground?.enabled) throw Error('选择文件时提前修改了草稿');
    const layout = [...container.querySelectorAll('label')].find((el) => el.textContent.trim() === '按钮布局');
    layout.querySelector('input').click();
    await Vue.nextTick();
    click('应用到草稿并预览');
    await Vue.nextTick();
    if (state.scene.underground?.wells[0]?.id !== 'test' || state.topBar.actions.some((a) => a.label === '不应导入'))
      throw Error('选择性导入失败');
    click('按钮布局');
    await Vue.nextTick();
    const selector = container.querySelector('select[aria-label="总览显示区域"]');
    selector.value = 'map';
    selector.dispatchEvent(new Event('change', { bubbles: true }));
    await Vue.nextTick();
    if (state.topBar.actions.find((a) => a.id === 'overview').region !== 'map') throw Error('按钮位置未应用');
    let exported;
    const createUrl = URL.createObjectURL;
    const linkClick = HTMLAnchorElement.prototype.click;
    try {
      URL.createObjectURL = (blob) => {
        exported = blob;
        return createUrl.call(URL, blob);
      };
      HTMLAnchorElement.prototype.click = function () {};
      click('导出配置');
      const json = JSON.parse(await exported.text());
      if (json.underground.wells[0]?.id !== 'test' || json.mapPoints) throw Error('导出配置错误');
    } finally {
      URL.createObjectURL = createUrl;
      HTMLAnchorElement.prototype.click = linkClick;
    }
  } finally {
    app.unmount();
    container.remove();
  }
}

async function checkOilfield(Component, Vue, C, importScene) {
  function check(condition, message) {
    if (!condition) throw Error(message);
  }
  async function until(condition, message) {
    for (let i = 0; i < 100; i++) {
      if (condition()) return;
      await new Promise((resolve) => setTimeout(resolve, 70));
    }
    throw Error(message);
  }
  const component = Vue.ref();
  const state = Vue.reactive({ globeOnly: true, sceneModels: [], underground: false, mode: 'default' });
  let status = {};
  let picked;
  let pickError;
  const app = Vue.createApp(() =>
    Vue.h(Component, {
      ...state,
      ref: component,
      onResourceStatus: (value) => {
        status = value;
      },
      onMapClick: (value) => {
        picked = value;
      },
      onPickError: (value) => {
        pickError = value;
      },
    }),
  );
  app.mount('#map');
  try {
    const response = await fetch('/vue/oilfield-demo/page-config.json');
    check(response.ok, '油田配置可下载');
    const scene = importScene(await response.text());
    await until(() => component.value?.getViewer(), '初始地图就绪');
    const viewer = component.value.getViewer();
    const failures = [];
    viewer.scene.renderError.addEventListener((unused, error) => failures.push(String(error)));
    const apply = (scene) =>
      Object.assign(state, {
        sceneGlobe: scene.globe,
        globeOnly: scene.globeOnly,
        sceneModels: scene.models,
        undergroundView: scene.underground,
      });
    apply(scene);
    const surfaceId = 'oilfield-demo-surface';
    const undergroundId = 'oilfield-demo-underground';
    function find(layer) {
      const primitives = viewer.scene.primitives;
      for (let i = 0; i < primitives.length; i++) {
        const item = primitives.get(i);
        if (item instanceof C.Cesium3DTileset && item.resource.url.endsWith('/' + layer + '/tileset.json')) return item;
      }
    }
    const landed = C.Cartesian3.fromDegrees(
      scene.globe.initialView.longitude,
      scene.globe.initialView.latitude,
      scene.globe.initialView.height,
    );
    await until(() => status[surfaceId] === 'ready' && status[undergroundId] === 'ready', '油田瓦片元数据加载失败');
    const surface = find('surface');
    const underground = find('underground');
    check(surface?.show && underground && !underground.show, '初次只显示地表模型');
    check(C.Cartesian3.distance(viewer.camera.positionWC, landed) < 0.01, '应用配置中的初始视角');
    check(viewer.terrainProvider instanceof C.EllipsoidTerrainProvider, '油田采用椭球地形');
    check(viewer.imageryLayers.get(0).imageryProvider instanceof C.OpenStreetMapImageryProvider, '油田采用 OSM 底图');
    check(viewer.entities.values.length === 0, '静态场景不生成设备标记');
    const errors = [];
    surface.tileFailed.addEventListener(({ message }) => errors.push(message));
    try {
      await until(() => surface.tilesLoaded && surface.totalMemoryUsageInBytes > 0, '真实地面 GLB 未加载');
    } catch (error) {
      throw Error(
        error.message +
          ' ' +
          JSON.stringify({
            errors,
            failures,
            status,
            memory: surface.totalMemoryUsageInBytes,
            width: viewer.canvas.width,
            height: viewer.canvas.height,
            pos: viewer.camera.positionCartographic,
            pixel: C.SceneTransforms.worldToWindowCoordinates(viewer.scene, surface.boundingSphere.center),
          }),
      );
    }
    state.underground = true;
    await Vue.nextTick();
    check(underground.show && viewer.scene.globe.translucency.enabled, '地下模型和局部透明生效');
    await until(() => underground.tilesLoaded && underground.totalMemoryUsageInBytes > 0, '真实地下 GLB 未加载');
    state.underground = false;
    await Vue.nextTick();
    check(!underground.show && C.Cartesian3.distance(viewer.camera.positionWC, landed) < 0.01, '返回时还原镜头');
    const wellhead = C.Cartesian3.fromDegrees(-112.997, 38.3015, 2.2);
    viewer.camera.lookAt(wellhead, new C.HeadingPitchRange(0.3, -0.55, 35));
    viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
    state.mode = 'pickPoint';
    await Vue.nextTick();
    await until(() => surface.tilesLoaded && surface.totalMemoryUsageInBytes > 0, '近景地上设备加载');
    const pixel = C.SceneTransforms.worldToWindowCoordinates(viewer.scene, wellhead);
    const canvas = viewer.scene.canvas;
    const rect = canvas.getBoundingClientRect();
    for (const type of ['pointerdown', 'pointerup']) {
      canvas.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 1,
          pointerType: 'mouse',
          clientX: rect.left + pixel.x,
          clientY: rect.top + pixel.y,
          bubbles: true,
          button: 0,
        }),
      );
    }
    await until(() => picked || pickError, '真实设备选点无回调');
    check(
      picked?.modelAnchor?.modelId === surfaceId,
      '设备表面未生成模型锚点 ' + (pickError || JSON.stringify(picked)),
    );
    apply({ globeOnly: true, models: [] });
    await Vue.nextTick();
    check(!find('surface') && !find('underground'), '撤销预览清除导入的模型');
    check(!failures.length, failures.join(', '));
  } finally {
    app.unmount();
  }
}

async function buildFixture() {
  const sourceFile = path.join(frontend, 'src/views/tb/map/CesiumMap.vue');
  // 禁用外部服务。保留 SFC 内的资源加载、视角、渲染与点位逻辑。
  const source = fs
    .readFileSync(sourceFile, 'utf8')
    .replace(/Cesium\.Ion\.defaultAccessToken\s*=[\s\S]*?;/g, '')
    .replace('Cesium.createWorldTerrainAsync()', 'Promise.resolve(new Cesium.EllipsoidTerrainProvider())')
    .replace('https://tile.openstreetmap.org/', '/imagery/')
    .replace(
      'Cesium.ImageryLayer.fromWorldImagery({})',
      'new Cesium.ImageryLayer(new Cesium.UrlTemplateImageryProvider({url:"/imagery/{z}/{x}/{y}.png"}))',
    );
  assert.ok(source.includes('Promise.resolve(new Cesium.EllipsoidTerrainProvider())'), '离线地形夹具失效');
  const { descriptor } = parse(source, { filename: sourceFile });
  const sfc = compileScript(descriptor, {
    id: 'cesium-test',
    inlineTemplate: true,
    fs: { fileExists: fs.existsSync, readFile: (f) => fs.readFileSync(f, 'utf8') },
  });
  const result = await esbuild.build({
    write: false,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    stdin: {
      contents: `import Component from 'test-sfc';import * as Vue from 'vue';import * as C from 'cesium';
      import Panel from 'test-settings';import {createDefaultMapTemplateState} from './src/views/tb/map/mapTemplateConfig.ts';
      import {importPageDraft,readPageDocument} from './src/views/tb/map/services/mapScenePageConfig.ts';
      export const run = async () => {
        await (${checkPageSettings.toString()})(Panel,Vue,createDefaultMapTemplateState());
        await (${checkMap.toString()})(Component,Vue,C);
        await (${checkOilfield.toString()})(Component,Vue,C,json => importPageDraft(readPageDocument(json),
          ['globe','resources','underground'],createDefaultMapTemplateState()).scene);
      };`,
      resolveDir: frontend,
    },
    define: {
      'import.meta.env.VITE_CESIUM_ION_TOKEN': '""',
      'import.meta.env.BASE_URL': '"/vue"',
      'process.env.NODE_ENV': '"production"',
      __VUE_OPTIONS_API__: 'true',
      __VUE_PROD_DEVTOOLS__: 'false',
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
    },
    plugins: [
      {
        name: 'offline-map',
        setup(build) {
          build.onResolve({ filter: /^test-settings$/ }, () => ({
            path: path.join(path.dirname(sourceFile), 'components/MapTopBarSettingsPanel.vue'),
            namespace: 'panel',
          }));
          build.onLoad({ filter: /.*/, namespace: 'panel' }, ({ path: filename }) => {
            const parsed = parse(fs.readFileSync(filename, 'utf8'), { filename });
            return {
              contents: compileScript(parsed.descriptor, { id: 'panel-test', inlineTemplate: true }).content,
              resolveDir: path.dirname(filename),
              loader: 'ts',
            };
          });
          build.onResolve({ filter: /^\/@\/(components\/Icon|hooks\/web\/useMessage)$/ }, (args) => ({
            path: args.path,
            namespace: 'ui-stubs',
          }));
          build.onLoad({ filter: /.*/, namespace: 'ui-stubs' }, () => ({
            contents: 'export const Icon = () => null; export const useMessage = () => ({showMessage() {}})',
          }));
          build.onResolve({ filter: /^test-sfc$/ }, () => ({ path: sourceFile, namespace: 'sfc' }));
          build.onLoad({ filter: /.*/, namespace: 'sfc' }, () => ({
            contents: sfc.content,
            resolveDir: path.dirname(sourceFile),
            loader: 'ts',
          }));
          build.onResolve({ filter: /api\/tb\/images$/ }, () => ({ path: 'images', namespace: 'offline' }));
          build.onLoad({ filter: /.*/, namespace: 'offline' }, () => ({
            contents: `export function downloadImage(){throw Error("测试未使用私有图片")}
              export const uploadImage = downloadImage, imagePreview = downloadImage, tbImagePrefix = 'tb-image;';`,
          }));
          build.onResolve({ filter: /^cesium$/ }, () => ({ path: '/cesium/index.js', external: true }));
        },
      },
    ],
  });
  return result.outputFiles[0].text;
}

function serveFixture(bundle) {
  const base = path.join(frontend, 'node_modules/cesium/Build/Cesium');
  const oilfield = path.join(frontend, 'public/oilfield-demo');
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost').pathname;
    if (url === '/') {
      res.setHeader('Content-Type', 'text/html;charset=utf-8');
      return res.end(`<!doctype html><style>html,body,#map,.cesium-shell,.cesium-container{width:100%;height:100%;margin:0}</style>
      <div id="map"></div><script>window.CESIUM_BASE_URL='/cesium/'</script><script type="module">
      import {run} from '/test.js'; try { await run(); window.outcome={passed:true}; }
      catch(e){window.outcome={passed:false,error:String(e),stack:e.stack}}</script>`);
    }
    if (url === '/test.js') {
      res.setHeader('Content-Type', 'text/javascript');
      return res.end(bundle);
    }
    if (['/surface.json', '/below.json', '/slow.json'].includes(url)) {
      const center = Cesium.Cartesian3.fromDegrees(110, 34, url === '/surface.json' ? 100 : -600);
      const tileset = {
        asset: { version: '1.1' },
        geometricError: 0,
        root: { refine: 'ADD', geometricError: 0, boundingVolume: { sphere: [center.x, center.y, center.z, 75] } },
      };
      res.setHeader('Content-Type', 'application/json');
      return setTimeout(() => res.end(JSON.stringify(tileset)), url === '/slow.json' ? 3000 : 0);
    }
    if (url.startsWith('/imagery/')) {
      res.setHeader('Content-Type', 'image/png');
      return res.end(
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWioAAAAASUVORK5CYII=',
          'base64',
        ),
      );
    }
    const prefix = url.startsWith('/vue/oilfield-demo/') ? '/vue/oilfield-demo' : '/cesium';
    const root = prefix === '/cesium' ? base : oilfield;
    const file = path.resolve(root, '.' + decodeURIComponent(url).slice(prefix.length));
    if (
      !url.startsWith(prefix + '/') ||
      !file.startsWith(root + path.sep) ||
      !fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    ) {
      res.statusCode = 404;
      return res.end();
    }
    res.setHeader(
      'Content-Type',
      file.endsWith('.js')
        ? 'text/javascript'
        : file.endsWith('.json')
          ? 'application/json'
          : 'application/octet-stream',
    );
    fs.createReadStream(file).pipe(res);
  });
}

function connectPipe(child) {
  const pending = new Map();
  let nextId = 0,
    buffer = '';
  child.stdio[4].setEncoding('utf8').on('data', (data) => {
    buffer += data;
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const request = pending.get(message.id);
      if (request) {
        pending.delete(message.id);
        if (message.error) request.reject(Error(message.error.message));
        else request.resolve(message.result);
      }
    }
  });
  child.once('exit', () => {
    for (const request of pending.values()) request.reject(Error('浏览器已退出'));
    pending.clear();
  });
  return (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
}

async function main() {
  const chrome = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find((file) => file && fs.existsSync(file));
  assert.ok(chrome, '请设置 CHROME_PATH 指向 Chrome 或 Edge');
  const server = serveFixture(await buildFixture());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'map-underground-test-'));
  const child = spawn(
    chrome,
    [
      '--headless=new',
      '--remote-debugging-pipe',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-first-run',
      '--disable-background-networking',
      '--user-data-dir=' + profile,
      'about:blank',
    ],
    { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  );
  const call = connectPipe(child);
  async function run() {
    const { targetId } = await call('Target.createTarget', { url: 'http://127.0.0.1:' + server.address().port });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    for (;;) {
      await delay(250);
      const { result } = await call(
        'Runtime.evaluate',
        { expression: 'window.outcome', returnByValue: true },
        sessionId,
      );
      if (result.value) {
        assert.ok(result.value.passed, result.value.stack || result.value.error);
        return;
      }
    }
  }
  let timeout;
  try {
    await Promise.race([
      run(),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(Error('WebGL 场景验证超时')), 60000);
      }),
    ]);
    console.log('Chrome WebGL2 通过：油田配置、两套 GLB、地上设备选点、地球预设、地下切换、失败回退、原有点位和视角。');
  } finally {
    clearTimeout(timeout);
    const exited = child.exitCode === null ? once(child, 'exit') : Promise.resolve();
    if (child.exitCode === null) void call('Browser.close').catch(() => {});
    const force = setTimeout(() => child.kill(), 2500);
    await exited;
    clearTimeout(force);
    server.closeAllConnections();
    server.close();
    fs.rmSync(profile, { force: true, recursive: true, maxRetries: 5, retryDelay: 250 });
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
