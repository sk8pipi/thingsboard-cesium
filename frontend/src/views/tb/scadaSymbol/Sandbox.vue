<template>
  <Alert v-if="error" :message="error" type="error" />
  <iframe
    ref="frame"
    :srcdoc="srcdoc"
    sandbox="allow-scripts"
    referrerpolicy="no-referrer"
    title="SCADA隔离运行"
    class="w-full border"
    style="height: 500px"
  ></iframe>
</template>
<script setup lang="ts">
  import { ref, watch, onBeforeUnmount } from 'vue';
  import { Alert } from 'ant-design-vue';
  import svgLibrary from './runtime/svg.js?raw';
  import animations from './runtime/animations.js?raw';
  import units from './runtime/units.js?raw';
  import tinycolor from './runtime/tinycolor.js?raw';
  import colors from './runtime/colors.js?raw';
  import runtime from './runtime/runtime.js?raw';
  import materialFont from '/@/assets/scada/MaterialIcons-Regular.ttf?inline';
  import { sanitizeSymbol, frameMetadata, bridgeMessage, safePropertyValues } from '/@/utils/tb/scada';
  import { scadaModules } from '/@/api/tb/scadaModule';
  import { scadaIcon } from '/@/utils/tb/scadaIconLoader';
  const props = defineProps<{ svg: string; metadata: any; values: any; properties: any; unitSystem?: string }>();
  const emit = defineEmits(['action', 'conditions', 'message']);
  const frame = ref<HTMLIFrameElement>(),
    srcdoc = ref(''),
    error = ref('');
  let channel = '',
    generation = 0,
    ready = false,
    windowStart = 0,
    count = 0,
    loaded = false;
  let initTimer: ReturnType<typeof setTimeout> | undefined;
  const conversions = new Map<
    string,
    { resolve: (value: any) => void; reject: () => void; timer: ReturnType<typeof setTimeout> }
  >();
  function post(data: any) {
    frame.value?.contentWindow?.postMessage({ ...data, channel, generation }, '*');
  }
  function clear() {
    clearTimeout(initTimer);
    for (const item of conversions.values()) {
      clearTimeout(item.timer);
      item.reject();
    }
    conversions.clear();
  }
  function safeProperties() {
    return safePropertyValues(props.properties, props.metadata.properties);
  }
  function rebuild() {
    clear();
    generation++;
    channel = crypto.randomUUID();
    const nonce = crypto.randomUUID().replaceAll('-', '');
    ready = false;
    loaded = false;
    error.value = '';
    const script = (code: string) => `<script nonce="${nonce}">${code.replace(/<\/script/gi, '<\\/script')}<\/script>`;
    // 只允许本页生成的脚本，未知SVG脚本/事件已移除。网络、导航嵌套资源均不开放。
    const policy = `default-src 'none'; connect-src 'none'; img-src 'none'; media-src 'none'; font-src data:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; script-src 'nonce-${nonce}' blob: 'unsafe-eval'; style-src 'unsafe-inline'`;
    const harden = `for(const key of ['RTCPeerConnection','webkitRTCPeerConnection','mozRTCPeerConnection','WebTransport','Worker','SharedWorker','BroadcastChannel']){try{Object.defineProperty(window,key,{value:undefined,writable:false,configurable:false});}catch{}}`;
    const inner = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${policy}"><meta http-equiv="x-dns-prefetch-control" content="off"><style>@font-face{font-family:'Material Icons';src:url(${materialFont})}html,body,#shape{margin:0;width:100%;height:100%;overflow:hidden}svg{max-width:100%;max-height:100%}</style></head><body><div id="shape"></div>${script(`window.SCADA_BOOT=${JSON.stringify({ channel, generation })};${harden}`)}${script(svgLibrary)}${script(animations)}${script(units)}${script(tinycolor)}${script(colors)}${script(runtime)}</body></html>`;
    // CSP connect-src不限制自身导航。增加不执行导入代码的外层，只允许内层blob导航，
    // 阻断脚本通过location跳转HTTP(S)发出请求；两层均无allow-same-origin。
    const outerPolicy = policy.replace("frame-src 'none'", 'frame-src blob:');
    const payload = JSON.stringify(inner).replace(/</g, '\\u003c');
    const wrapper = `(() => {const f=document.createElement('iframe');f.setAttribute('sandbox','allow-scripts');f.setAttribute('referrerpolicy','no-referrer');f.style='width:100%;height:100%;border:0';const queue=[];let loaded=false;const url=URL.createObjectURL(new Blob([${payload}],{type:'text/html'}));f.src=url;addEventListener('message',e=>{if(e.source===parent){if(loaded)f.contentWindow.postMessage(e.data,'*');else queue.push(e.data);}else if(e.source===f.contentWindow){if(e.data?.type==='ready'&&e.data.bootstrap){loaded=true;queue.splice(0).forEach(data=>f.contentWindow.postMessage(data,'*'));}parent.postMessage(e.data,'*');}});f.addEventListener('load',()=>{loaded=true;queue.splice(0).forEach(data=>f.contentWindow.postMessage(data,'*'));});document.body.append(f);})();`;
    srcdoc.value = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${outerPolicy}"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}</style></head><body>${script(wrapper)}</body></html>`;
  }
  function initialize() {
    if (loaded) return;
    try {
      post({
        type: 'init',
        svg: sanitizeSymbol(props.svg),
        metadata: frameMetadata(props.metadata),
        values: props.values,
        properties: safeProperties(),
        unitSystem: props.unitSystem,
      });
      const ticket = generation;
      initTimer = setTimeout(() => {
        if (ticket === generation && !ready) error.value = '沙箱初始化超时，请更新预览重试';
      }, 5000);
    } catch {
      error.value = 'SVG或元数据无效，无法预览';
    }
  }
  function message(event: MessageEvent) {
    if (event.source !== frame.value?.contentWindow || !bridgeMessage(event.data, channel, generation)) return;
    const now = Date.now();
    if (now - windowStart > 1000) {
      windowStart = now;
      count = 0;
    }
    if (++count > 30) {
      error.value = '沙箱消息频率超限，已停止';
      clear();
      srcdoc.value = '';
      generation++;
      return;
    }
    const data = event.data;
    if (data.type === 'ready') {
      if (data.bootstrap) initialize();
      else {
        ready = true;
        loaded = true;
        clearTimeout(initTimer);
      }
    } else if (data.type === 'error') error.value = 'SCADA函数执行失败；请检查函数、标签及支持的API';
    else if (
      data.type === 'icon' &&
      typeof data.name === 'string' &&
      data.name.length < 100 &&
      typeof data.requestId === 'string'
    ) {
      const ticket = generation;
      scadaIcon(data.name)
        .then((svg) => {
          if (ticket === generation) post({ type: 'iconResult', requestId: data.requestId, svg });
        })
        .catch(() => {
          if (ticket === generation) post({ type: 'iconResult', requestId: data.requestId });
        });
    } else if (data.type === 'conditions') emit('conditions', data.conditions || {});
    else if (data.type === 'action')
      emit('action', { behaviorId: data.behaviorId, value: data.value, requestId: data.requestId, generation });
    else if (data.type === 'converted') {
      const item = conversions.get(data.requestId);
      if (!item) return;
      clearTimeout(item.timer);
      conversions.delete(data.requestId);
      if (data.error) item.reject();
      else item.resolve(data.value);
    }
  }
  async function convert(direction: string, value: any, setting: any, valueType?: string) {
    const ticket = generation;
    const fn = direction === 'read' ? setting?.dataToValueFunction : setting?.valueToDataFunction;
    const modules = setting?.type === 'FUNCTION' ? await scadaModules(fn) : {};
    if (ticket !== generation) throw new Error('沙箱已重建');
    return new Promise<any>((resolve, reject) => {
      if (!ready) {
        reject(new Error('沙箱未就绪'));
        return;
      }
      const requestId = crypto.randomUUID();
      const fail = () => reject(new Error('值转换失败或沙箱已停止'));
      const timer = setTimeout(() => {
        conversions.delete(requestId);
        fail();
      }, 5000);
      conversions.set(requestId, { resolve, reject: fail, timer });
      post({ type: 'convert', requestId, direction, value, setting, valueType, modules });
    });
  }
  function actionResult(requestId: string, success: boolean, expectedGeneration: number) {
    if (expectedGeneration === generation) post({ type: 'actionResult', requestId, success });
  }
  defineExpose({ convert, actionResult });
  watch([() => props.svg, () => props.metadata, () => props.unitSystem], rebuild, { deep: true, immediate: true });
  watch(
    [() => props.values, () => props.properties],
    () => {
      if (ready) post({ type: 'values', values: props.values, properties: safeProperties() });
    },
    { deep: true },
  );
  window.addEventListener('message', message);
  onBeforeUnmount(() => {
    generation++;
    clear();
    window.removeEventListener('message', message);
    srcdoc.value = '';
  });
</script>
