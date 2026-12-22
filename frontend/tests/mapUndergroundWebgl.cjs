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
        !document.body.textContent.includes('「全部资产」') &&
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
    state.undergroundDeviceOverview = true;
    state.undergroundAssetIds = null;
    state.undergroundFocusAssetId = 'B';
    state.underground = true;
    await Vue.nextTick();
    check(below.show && wells.entities.values.length === 3, '用户资产选择保留其他归属的模型和示意井');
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
    function click(pixel) {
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
    }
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
    function find(layer, field = 'oilfield-demo') {
      const primitives = viewer.scene.primitives;
      for (let i = 0; i < primitives.length; i++) {
        const item = primitives.get(i);
        if (item instanceof C.Cesium3DTileset && item.resource.url.endsWith(`/${field}/${layer}/tileset.json`))
          return item;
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
    const boreAxes = viewer.dataSources.getByName('oilfield-bore-axes')[0];
    check(boreAxes?.show && boreAxes.entities.values.length === 2, '地下浏览呈现两口井的井轨迹');
    state.undergroundAssetIds = ['selected-asset'];
    await Vue.nextTick();
    check(!underground.show && !boreAxes.show && !viewer.scene.globe.translucency.enabled, '选择资产后隐藏未绑定资源');
    check(document.body.textContent.includes('切换到「全部资产」'), '筛选为空时提示从全部资产查看未绑定资源');
    state.undergroundAssetIds = null;
    await Vue.nextTick();
    check(underground.show && boreAxes.show && viewer.scene.globe.translucency.enabled, '全部资产恢复未绑定资源');
    check(!document.body.textContent.includes('切换到「全部资产」'), '恢复地下内容后移除空状态提示');
    check(
      boreAxes.entities.values.every((entity) => entity.polyline.width.getValue() >= 5),
      '总览轨迹可辨',
    );
    const focused = C.Cartesian3.clone(viewer.camera.positionWC);
    const surfaceLight = surface.lightColor;
    for (const opacity of [0.05, 0.18, 0.1]) {
      state.undergroundView = { ...state.undergroundView, opacity, brightness: 1.9 };
      await Vue.nextTick();
      check(viewer.scene.globe.translucency.frontFaceAlpha === opacity, '地下透明度');
      check(underground.lightColor?.x === 1.9 && surface.lightColor === surfaceLight, '只调整地下模型亮度');
      check(C.Cartesian3.equals(focused, viewer.camera.positionWC), '调整亮度不抢镜头');
    }
    const axes = underground.extras.oilfieldBoreAxes;
    const injection = C.Cartesian3.unpackArray(axes.find(({ well }) => well === 'INJ-01').positions);
    const production = C.Cartesian3.unpackArray(axes.find(({ well }) => well === 'PROD-01').positions);
    const target = C.Cartesian3.lerp(injection[5], injection[6], 0.75, new C.Cartesian3());
    const content = underground.root.content;
    check(content.featuresLength === 26, '地下模型包含十六个套管和水泥环、九个设备及一个储层');
    const features = Array.from({ length: content.featuresLength }, (_, i) => content.getFeature(i));
    const cement = features.filter((feature) => feature.getProperty('partKind') === 'cement');
    const formation = features.find((feature) => feature.getProperty('partKind') === 'formation');
    const devices = features.filter((feature) => feature.getProperty('partKind') === 'device');
    check(cement.length === 8 && cement.every((feature) => feature.show), '浏览显示半透明水泥环');
    check(
      formation?.show && devices.length === 9 && devices.every((feature) => feature.show),
      '储层和九个井下设备可见',
    );
    state.undergroundPicking = true;
    state.mode = 'pickPoint';
    await Vue.nextTick();
    await until(() => cement.every((feature) => !feature.show), '选点暂隐水泥环');
    check(!formation.show && !boreAxes.show && devices.every((feature) => feature.show), '选点避开示意层并保留设备');
    viewer.camera.lookAt(target, new C.HeadingPitchRange(-0.6, -0.4, 20));
    viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
    await until(() => underground.tilesLoaded, '近景地下瓦片加载');
    const targetPixel = C.SceneTransforms.worldToWindowCoordinates(viewer.scene, target);
    try {
      await until(() => viewer.scene.pick(targetPixel, 1, 1)?.getProperty?.('partKind') === 'casing', '完整套管可命中');
    } catch (error) {
      const targetHit = viewer.scene.pick(targetPixel, 1, 1);
      throw Error(
        error.message +
          ' ' +
          JSON.stringify({
            targetPixel,
            distance: C.Cartesian3.distance(viewer.camera.positionWC, target),
            part: targetHit?.getProperty?.('partKind'),
            failures,
          }),
      );
    }
    click(targetPixel);
    await until(() => picked || pickError, '地下拾取无回调');
    check(
      picked?.sceneLayer === 'underground' && picked.modelAnchor.modelId === undergroundId,
      '地下锚点错误 ' + (pickError || JSON.stringify(picked)),
    );
    const casingHeight = C.Cartographic.fromCartesian(target).height;
    check(Math.abs(picked.height - casingHeight) < 1 && picked.wellDepth > 2000, '负椭球高和井口垂深');
    check(component.value.isCurrentModelPick(picked), '地下候选可以确认');
    const pump = C.Cartesian3.lerp(production[3], production[4], 0.2, new C.Cartesian3());
    viewer.camera.lookAt(pump, new C.HeadingPitchRange(0.6, -0.4, 80));
    viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
    const pumpPixel = C.SceneTransforms.worldToWindowCoordinates(viewer.scene, pump);
    await until(() => viewer.scene.pick(pumpPixel, 1, 1)?.getProperty?.('partKind') === 'device', '电潜泵模型可命中');
    picked = undefined;
    pickError = undefined;
    click(pumpPixel);
    await until(() => picked || pickError, '井下设备拾取无回调');
    check(
      picked?.sceneLayer === 'underground' && picked.modelAnchor.modelId === undergroundId && picked.height < 0,
      '井下设备未生成地下锚点 ' + (pickError || JSON.stringify(picked)),
    );
    state.undergroundPicking = false;
    state.mode = 'default';
    const point = {
      ...picked,
      id: 'underground-picked',
      entityId: 'device-below',
      name: '电潜泵',
      entityName: '电潜泵',
      type: 'sensor',
      entityType: 'DEVICE',
      positionSource: 'device',
    };
    state.sensorPoints = [point];
    await Vue.nextTick();
    await until(() => cement.every((feature) => feature.show), '结束选点恢复水泥环');
    check(formation.show && boreAxes.show, '结束选点恢复井轨迹和储层');
    await until(() => component.value.getPointEntity(point.id)?.show, '地下模式显示地下设备点位');
    const surfacePoint = {
      ...point,
      id: 'surface-pump-monitor',
      entityId: 'device-surface',
      type: 'camera',
      sceneLayer: undefined,
      modelAnchor: undefined,
      height: 8,
    };
    const otherPoint = { ...point, id: 'other-underground-device', entityId: 'device-other', longitude: -112.997 };
    const entity = (id) => component.value.getPointEntity(id);
    state.undergroundDeviceOverview = true;
    state.sensorPoints = [point, otherPoint];
    state.cameraPoints = [surfacePoint];
    await until(() => entity(surfacePoint.id)?.show && entity(otherPoint.id)?.show, '用户地下视角同时显示两层设备');
    await component.value.flyToOverview();
    const overviewCamera = C.Cartesian3.clone(viewer.camera.positionWC);

    // MapHome passes the points whose device IDs match the selected asset and its descendants.
    state.undergroundFocusAssetId = 'production';
    state.sensorPoints = [point];
    await until(
      () => entity(point.id)?.show && entity(surfacePoint.id)?.show && !entity(otherPoint.id),
      '仅保留当前资产的两层设备',
    );
    check(surface.show && underground.show && boreAxes.show, '选择资产时保留地上模型和整套地下模型及井轨迹');
    check(C.Cartesian3.equals(overviewCamera, viewer.camera.positionWC), '选择资产时保持完整场景的镜头');
    check(viewer.scene.globe.translucency.enabled, '资产切换时保留局部透视');
    const translucency = viewer.scene.globe.translucency.rectangle;
    check(
      C.Rectangle.contains(translucency, C.Cartographic.fromDegrees(point.longitude, point.latitude)),
      '局部透视覆盖匹配的地下设备位置',
    );
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    for (const device of [point, surfacePoint]) {
      const position = entity(device.id).position.getValue(viewer.clock.currentTime);
      const pixel = C.SceneTransforms.worldToWindowCoordinates(viewer.scene, position);
      check(
        C.Cartesian3.distance(position, C.Cartesian3.fromDegrees(device.longitude, device.latitude, device.height)) <
          0.01,
        '保留设备正式位置',
      );
      check(
        pixel &&
          pixel.x > 0 &&
          pixel.y > 0 &&
          pixel.x < viewer.canvas.clientWidth &&
          pixel.y < viewer.canvas.clientHeight,
        '两层设备均纳入取景 ' +
          JSON.stringify({
            id: device.id,
            pixel,
            size: [viewer.canvas.clientWidth, viewer.canvas.clientHeight],
            camera: viewer.camera.positionCartographic,
          }),
      );
    }
    check(!document.body.textContent.includes('当前资产暂无地下内容'), '有地下设备点位时不显示空状态');
    const assetCamera = C.Cartesian3.clone(viewer.camera.positionWC);
    state.sensorPoints = [{ ...point, online: false }];
    await Vue.nextTick();
    check(C.Cartesian3.equals(assetCamera, viewer.camera.positionWC), '设备状态更新不抢镜头');

    state.undergroundFocusAssetId = 'injection';
    state.sensorPoints = [otherPoint];
    state.cameraPoints = [];
    await until(
      () => entity(otherPoint.id)?.show && !entity(point.id) && !entity(surfacePoint.id),
      '切换到另一资产后移除原设备点位',
    );
    check(underground.show && boreAxes.show, '切换资产时完整模型和井轨迹保持显示');
    check(C.Cartesian3.equals(assetCamera, viewer.camera.positionWC), '切换资产时保持完整场景的镜头');

    state.undergroundFocusAssetId = 'surface-only';
    state.sensorPoints = [];
    state.cameraPoints = [surfacePoint];
    await until(() => !entity(otherPoint.id) && entity(surfacePoint.id)?.show, '只有地上设备时仍保持显示');
    check(underground.show && viewer.scene.globe.translucency.enabled, '只有地上设备时也保留地下模型和透视');
    check(!document.body.textContent.includes('当前资产暂无地下内容'), '有地下模型时不显示空状态');

    state.undergroundFocusAssetId = '';
    state.sensorPoints = [point, otherPoint];
    await until(
      () => underground.show && entity(point.id)?.show && entity(otherPoint.id)?.show,
      '全部资产恢复设备与整套模型',
    );
    picked = undefined;
    state.underground = false;
    await Vue.nextTick();
    check(!underground.show && C.Cartesian3.distance(viewer.camera.positionWC, landed) < 0.01, '返回时还原镜头');
    check(!boreAxes.show && boreAxes.entities.values.length === 0, '地表不显示地下轨迹');
    await until(() => !component.value.getPointEntity(point.id)?.show, '地表不显示地下设备点位');
    check(entity(surfacePoint.id)?.show, '返回地表时保留地上设备点位');
    const wellhead = C.Cartesian3.fromDegrees(-112.997, 38.3015, 2.2);
    viewer.camera.lookAt(wellhead, new C.HeadingPitchRange(0.3, -0.55, 35));
    viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
    state.mode = 'pickPoint';
    await Vue.nextTick();
    await until(() => surface.tilesLoaded && surface.totalMemoryUsageInBytes > 0, '近景地上设备加载');
    click(C.SceneTransforms.worldToWindowCoordinates(viewer.scene, wellhead));
    await until(() => picked || pickError, '真实设备选点无回调');
    check(
      picked?.modelAnchor?.modelId === surfaceId,
      '设备表面未生成模型锚点 ' + (pickError || JSON.stringify(picked)),
    );
    const expansion = await fetch('/vue/oilfield-expansion.json');
    check(expansion.ok, '油田追加配置可下载');
    const expandedScene = importScene(await expansion.text(), scene);
    state.mode = 'default';
    apply(expandedScene);
    await until(
      () => expandedScene.models.length === 6 && expandedScene.models.every(({ id }) => status[id] === 'ready'),
      '六份油田资源可加载',
    );
    check(find('surface') === surface && find('underground') === underground, '追加时保留原油田模型实例');
    check(find('surface', 'oilfield-02').show && find('surface', 'oilfield-03').show, '地表显示新增油田');
    const flyToBounds = viewer.camera.flyToBoundingSphere;
    let overviewBounds;
    viewer.camera.flyToBoundingSphere = (bounds) => (overviewBounds = bounds);
    try {
      await component.value.flyToOverview();
    } finally {
      viewer.camera.flyToBoundingSphere = flyToBounds;
    }
    check(
      [surface, find('surface', 'oilfield-02'), find('surface', 'oilfield-03')].every(
        ({ boundingSphere }) =>
          overviewBounds &&
          C.Cartesian3.distance(overviewBounds.center, boundingSphere.center) <= overviewBounds.radius,
      ),
      '有既存地表点位时总览仍覆盖三套模型',
    );
    state.underground = true;
    await until(() => boreAxes.show && boreAxes.entities.values.length === 6, '地下显示六口井的轨迹');
    check(
      boreAxes.entities.values
        .map(({ name }) => name)
        .sort()
        .join(',') ===
        ['INJ-01', 'INJ-02', 'INJ-03', 'PROD-01', 'PROD-02', 'PROD-03'].map((name) => name + ' 井轨迹').join(','),
      '井轨迹编号与新增设备一致',
    );
    state.undergroundPicking = true;
    state.mode = 'pickPoint';
    await Vue.nextTick();
    check(!boreAxes.show, '六口井轨迹在选点时隐藏');
    for (const number of ['02', '03']) {
      const field = 'oilfield-' + number;
      const tileset = find('underground', field);
      const axis = tileset.extras.oilfieldBoreAxes.find(({ well }) => well === 'INJ-' + number);
      const stations = C.Cartesian3.unpackArray(axis.positions);
      const point = C.Cartesian3.lerp(stations[5], stations[6], 0.75, new C.Cartesian3());
      viewer.camera.lookAt(point, new C.HeadingPitchRange(-0.6, -0.4, 20));
      viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
      await until(() => tileset.totalMemoryUsageInBytes > 0 && tileset.tilesLoaded, field + ' 地下模型近景加载');
      check(tileset.show, field + ' 的地下模型可见');
      const features = Array.from({ length: tileset.root.content.featuresLength }, (_, i) =>
        tileset.root.content.getFeature(i),
      );
      const guides = features.filter((feature) => ['cement', 'formation'].includes(feature.getProperty('partKind')));
      await until(() => guides.length === 9 && guides.every((feature) => !feature.show), field + ' 水泥环和储层暂隐');
      const pixel = C.SceneTransforms.worldToWindowCoordinates(viewer.scene, point);
      await until(() => viewer.scene.pick(pixel, 1, 1)?.getProperty?.('partKind') === 'casing', field + ' 套管可命中');
      picked = undefined;
      pickError = undefined;
      click(pixel);
      await until(() => picked || pickError, field + ' 地下选点回调');
      check(picked?.modelAnchor?.modelId === field + '-underground', field + ' 点位归属到对应模型');
    }
    apply({ globeOnly: true, models: [] });
    await Vue.nextTick();
    check(!find('surface') && !find('underground'), '撤销预览清除导入的模型');
    check(!failures.length, failures.join(', '));
  } finally {
    app.unmount();
  }
}

async function checkDashboardLayer(Layer, Vue, resolveCanvas, defaults) {
  const first = '11111111-1111-1111-1111-111111111111';
  const second = '22222222-2222-2222-2222-222222222222';
  const item = (i) => ({ i, x: 0, y: 0, w: 3, h: 3 });
  const template = {
    ...defaults,
    layout: [item('default')],
    widgets: Object.fromEntries(['default', 'injection', 'production'].map((id) => [id, { id }])),
    assetDashboards: {
      [first]: { layout: [item('injection')], viewport: defaults.viewport },
      [second]: { layout: [item('production')], viewport: defaults.viewport },
    },
  };
  const selected = Vue.ref('');
  const events = [];
  const container = document.createElement('div');
  document.body.append(container);
  const app = Vue.createApp({
    render() {
      const { canvas, dedicated } = resolveCanvas(template, selected.value);
      const isFirst = selected.value === first;
      return Vue.h(Layer, {
        storageKey: 'map-widget-layer-test',
        data: { ...template, layout: canvas.layout },
        runtimeDevices: { inj: {}, prod: {} },
        scopeDeviceIds: dedicated ? new Set([isFirst ? 'inj' : 'prod']) : null,
        runtime: {
          connect() {},
          unmountWidgetRuntime(id) {
            events.push(id);
          },
        },
      });
    },
  });
  const check = async (assetId, widgetId, deviceIds) => {
    selected.value = assetId;
    for (let i = 0; i < 10; i++) await Vue.nextTick();
    const widgets = [...container.querySelectorAll('[data-fixture-widget]')];
    const expected = widgetId + ':' + deviceIds;
    if (widgets.length !== 1 || widgets[0].textContent !== expected) {
      throw Error('仪表盘切换结果错误：' + expected + ' / ' + widgets.map((el) => el.textContent).join(','));
    }
  };
  try {
    app.mount(container);
    await check('', 'default', 'inj,prod');
    await check(first, 'injection', 'inj');
    selected.value = second;
    await Vue.nextTick();
    await check(first, 'injection', 'inj');
    await check(second, 'production', 'prod');
    await check('unconfigured', 'default', 'inj,prod');
    await check('', 'default', 'inj,prod');
    if (!events.includes('injection') || !events.includes('production')) throw Error('切换后旧部件订阅未释放');
  } finally {
    app.unmount();
    container.remove();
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
    loader: { '.css': 'empty' },
    stdin: {
      contents: `import Component from 'test-sfc';import * as Vue from 'vue';import * as C from 'cesium';
      import Panel from 'test-settings';import Layer from 'test-dashboard-layer';
      import {createDefaultMapTemplateState,resolveMapDashboardCanvas} from './src/views/tb/map/mapTemplateConfig.ts';
      import {importPageDraft,readPageDocument} from './src/views/tb/map/services/mapScenePageConfig.ts';
      export const run = async () => {
        await (${checkPageSettings.toString()})(Panel,Vue,createDefaultMapTemplateState());
        await (${checkDashboardLayer.toString()})(Layer,Vue,resolveMapDashboardCanvas,createDefaultMapTemplateState());
        await (${checkMap.toString()})(Component,Vue,C);
        await (${checkOilfield.toString()})(Component,Vue,C,(json, base) => importPageDraft(readPageDocument(json),
          base ? ['resources'] : ['globe','resources','underground'],
          base ? {...createDefaultMapTemplateState(), scene: base} : createDefaultMapTemplateState()).scene);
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
          build.onResolve({ filter: /^test-dashboard-layer$/ }, () => ({
            path: path.join(path.dirname(sourceFile), 'MapWidgetLayer.vue'),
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
          build.onResolve(
            { filter: /\/dashboard\/runtime\/(datasourceRuntime|widgets\/(WidgetHost.vue|core\/widgetInstance))$/ },
            (args) => ({
              path: args.path,
              namespace: 'widget-transport',
            }),
          );
          build.onLoad({ filter: /.*/, namespace: 'widget-transport' }, () => ({
            contents: `import { h } from 'vue';
              export const createDatasourceRuntime = () => { throw Error('缺少测试运行时'); };
              export const normalizeWidgetRecord = (widgets) => widgets || {};
              export const widgetAppearanceStyleText = () => '';
              export default ({ widget, context }) => h('div', {'data-fixture-widget': true},
                widget.id + ':' + Object.keys(context.runtimeDevices || {}).join(','));`,
            resolveDir: frontend,
            loader: 'js',
          }));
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
  const publicDir = path.join(frontend, 'public');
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
    const prefix = url.startsWith('/vue/') ? '/vue' : '/cesium';
    const root = prefix === '/cesium' ? base : publicDir;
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

function checkOilfieldGeometry(field) {
  const glb = fs.readFileSync(path.join(frontend, `public/${field}/underground/underground.glb`));
  const { meshes, accessors } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  const geometry = new Map(meshes.map((mesh) => [mesh.name, accessors[mesh.primitives[0].attributes.POSITION]]));
  const cement = [...geometry].filter(([name]) => name.endsWith('水泥环'));
  assert.equal(cement.length, 8);
  for (const [name, bounds] of cement) {
    const casing = geometry.get(name.slice(0, -'水泥环'.length));
    assert.ok(casing && Math.abs(bounds.min[1] - casing.min[1]) < 1, name + '与套管沿相同井轨迹');
  }
  const devices = [...geometry].filter(([name]) => !/(套管|导管|储层)/.test(name));
  assert.equal(devices.length, 9);
  assert.ok(
    devices.every(([, bounds]) => bounds.max[1] < -500),
    '井下设备保持设计测深',
  );
}

async function main() {
  for (const field of ['oilfield-demo', 'oilfield-02', 'oilfield-03']) checkOilfieldGeometry(field);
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
    console.log('Chrome WebGL2 通过：新旧油田资源追加、六口井轨迹、三处地下选点及原油田点位行为。');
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
