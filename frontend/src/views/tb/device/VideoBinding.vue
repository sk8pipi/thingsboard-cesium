<template>
  <section class="video-binding">
    <a-alert
      message="列表展示视频平台已登记的全部拉流代理源，包含在线、离线和已占用源，可分页搜索。选择并保存后，大屏中该设备的视频点位即可点击播放。"
      type="info"
      show-icon
    />
    <a-spin :spinning="loading">
      <a-alert v-if="error" :message="error" type="error" show-icon class="mt-4" />
      <a-button v-if="error && !loaded" class="mt-3" :disabled="busy" @click="reload">重新加载</a-button>
      <div v-if="loaded" class="binding-card">
        <h3>当前绑定</h3>
        <template v-if="binding">
          <a-descriptions :column="2" size="small">
            <a-descriptions-item label="业务编号">{{ binding.cameraCode }}</a-descriptions-item>
            <a-descriptions-item label="视频源">{{ currentSource?.name || binding.streamId }}</a-descriptions-item>
            <a-descriptions-item label="流标识">{{ binding.streamApp }} / {{ binding.streamId }}</a-descriptions-item>
            <a-descriptions-item label="媒体节点">{{ binding.mediaServerId || '未固定 / 暂未知' }}</a-descriptions-item>
            <a-descriptions-item label="播放方式">HLS · 主码流</a-descriptions-item>
            <a-descriptions-item label="状态">{{
              binding.enabled ? '已绑定 · 请试播确认画面' : '绑定已禁用'
            }}</a-descriptions-item>
          </a-descriptions>
          <a-alert v-if="sourceMessage" :message="sourceMessage" type="warning" show-icon class="my-3" />
          <a-space>
            <a-button :loading="previewLoading" :disabled="busy || !binding.enabled" @click="previewCurrentBinding"
              >试播当前源</a-button
            >
            <a-button :disabled="busy" @click="editing = true">更换视频源</a-button>
            <a-button danger :disabled="busy" @click="unbind">解除绑定</a-button>
            <a-button :disabled="busy" @click="reload">刷新绑定</a-button>
          </a-space>
        </template>
        <template v-else>
          <a-empty description="尚未绑定视频源。请在下方选择已有视频源。" :image="undefined" />
          <a-button :disabled="busy" @click="reload">刷新绑定</a-button>
        </template>
      </div>
      <div v-if="loaded && (!binding || editing)" class="binding-card">
        <h3>选择视频源</h3>
        <p>流状态表示视频平台是否正在拉流；绑定状态表示是否已有设备使用该源，与是否有人观看无关。</p>
        <a-space class="mb-3">
          <a-input-search
            v-model:value="search"
            placeholder="搜索源名称、app 或 stream"
            allow-clear
            @search="searchSources"
            style="width: 280px"
          />
          <a-button :loading="catalogLoading" :disabled="busy" @click="fetchSources">刷新源列表</a-button>
          <a-button v-if="binding" :disabled="busy" @click="cancelEdit">取消更换</a-button>
        </a-space>
        <a-alert v-if="catalogError" :message="catalogError" type="warning" show-icon class="mb-3" />
        <a-table
          :columns="columns"
          :data-source="sources"
          :loading="catalogLoading"
          :pagination="false"
          :row-key="rowKey"
          size="small"
          :scroll="{ x: 760 }"
        >
          <template #bodyCell="{ column, record: source }">
            <template v-if="column.key === 'status'">
              <a-tag :color="source.online ? 'green' : 'default'">{{
                source.online ? '流运行中' : '未运行 / 离线'
              }}</a-tag>
              <a-tag v-if="source.occupied" color="orange">已被其他设备占用</a-tag>
              <a-tag v-else-if="source.boundToCurrentDevice">当前绑定</a-tag>
              <div v-for="camera in occupyingDevices(source)" :key="camera.tbDeviceId" class="source-owner">
                绑定设备：{{ camera.cameraCode || camera.name }}
                <small>{{ camera.tbDeviceId }}</small>
              </div>
            </template>
            <template v-else-if="column.key === 'select'">
              <a-button
                size="small"
                :type="selected?.sourceId === source.sourceId ? 'primary' : 'default'"
                :disabled="source.occupied || busy"
                @click="selectSource(source)"
              >
                {{ selected?.sourceId === source.sourceId ? '已选择' : '选择' }}
              </a-button>
            </template>
          </template>
        </a-table>
        <a-pagination
          class="mt-3"
          :current="page + 1"
          :page-size="20"
          :total="total"
          :show-size-changer="false"
          @change="changePage"
        />
        <div v-if="selected" class="draft-card">
          <strong>待保存：{{ selected.name }}</strong>
          <p
            >{{ selected.app }} / {{ selected.stream }} · {{ selected.mediaServerId || '媒体节点暂未知' }} · HLS /
            主码流</p
          >
          <a-alert
            v-if="!selected.mediaServerId"
            message="未固定媒体节点：可以绑定直播，但 Hook 状态同步需在节点确定后刷新并重新保存。"
            type="warning"
            class="mb-3"
          />
          <a-space>
            <a-button :loading="previewLoading" :disabled="busy" @click="preview(selected!)">预览所选源</a-button>
            <a-button type="primary" :loading="saving" :disabled="!dirty || loading || previewLoading" @click="save"
              >保存绑定</a-button
            >
          </a-space>
        </div>
      </div>
      <div v-if="playback || previewLoading || previewError" ref="previewPanel" class="binding-card">
        <h3>{{ previewKind === 'current' ? '当前绑定试播' : '独立预览' }} · {{ previewName }}</h3>
        <p>此预览不会修改当前绑定。推荐 H264；H265 等编码能否播放，以当前浏览器实际预览为准。</p>
        <a-spin :spinning="previewLoading">
          <video
            :key="playerKey"
            v-show="playback"
            ref="videoElement"
            controls
            autoplay
            muted
            playsinline
            class="preview-player"
            @loadeddata="frameReady"
            @playing="playerStarted"
            @error="playerError"
          ></video>
        </a-spin>
        <a-alert
          v-if="playback && !playerReady && !previewError"
          message="已取得播放会话，正在等待视频源和画面就绪（最多 25 秒）…"
          type="info"
          show-icon
        />
        <a-alert
          v-if="autoplayBlocked"
          message="浏览器没有自动开始播放，请点击播放器中的播放按钮。"
          type="warning"
          show-icon
        />
        <a-alert v-if="previewError" :message="previewError" type="error" show-icon />
        <a-space class="mt-3">
          <a-checkbox :checked="verified" :disabled="!playerReady" @change="verified = $event.target.checked"
            >我已确认画面与该监控位置一致</a-checkbox
          >
          <a-button @click="stopPreview">停止预览</a-button>
        </a-space>
      </div>
    </a-spin>
  </section>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
  import {
    Alert as AAlert,
    Checkbox as ACheckbox,
    Descriptions as ADescriptions,
    DescriptionsItem as ADescriptionsItem,
    Empty as AEmpty,
    Pagination as APagination,
    Space as ASpace,
    Spin as ASpin,
    Table as ATable,
    Tag as ATag,
    Modal,
    message,
  } from 'ant-design-vue';
  import Hls from 'hls.js';
  import {
    getManagedVideoBinding,
    getVideoSources,
    getVideoCameras,
    previewVideoSource,
    stopVideoPreview,
    startVideoPlayback,
    stopVideoPlayback,
    saveManagedVideoBinding,
    deleteManagedVideoBinding,
    type VideoCameraBinding,
    type VideoCameraInfo,
    type VideoSource,
    type VideoPlaybackInfo,
  } from '/@/api/tb/video';
  import { createVideoBindingPreview } from './videoBindingPreview';

  const props = defineProps<{ deviceId: string }>();
  const binding = ref<VideoCameraBinding | null>(null);
  const currentSource = ref<VideoSource | null>(null);
  const selected = ref<VideoSource | null>(null);
  const sources = ref<VideoSource[]>([]);
  const readableCameras = ref<VideoCameraInfo[]>([]);
  const search = ref('');
  const page = ref(0);
  const total = ref(0);
  const loading = ref(false);
  const loaded = ref(false);
  const catalogLoading = ref(false);
  const saving = ref(false);
  const previewLoading = ref(false);
  const editing = ref(false);
  const error = ref('');
  const sourceMessage = ref('');
  const catalogError = ref('');
  const previewError = ref('');
  const previewName = ref('');
  const playback = ref<VideoPlaybackInfo>();
  const previewPanel = ref<HTMLDivElement>();
  const previewKind = ref<'source' | 'current'>('source');
  const autoplayBlocked = ref(false);
  const videoElement = ref<HTMLVideoElement>();
  const playerKey = ref(0);
  const playerReady = ref(false);
  const verified = ref(false);
  const verifiedSource = ref('');
  let hls: Hls | undefined;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  let firstFrameTimer: ReturnType<typeof setTimeout> | undefined;
  let loadGeneration = 0;
  let catalogGeneration = 0;
  let previewGeneration = 0;
  const leases = createVideoBindingPreview(previewVideoSource, stopVideoPreview);
  const currentLeases = createVideoBindingPreview(
    (deviceId: string) => startVideoPlayback(deviceId, { protocol: 'hls', streamProfile: 'main' }),
    (deviceId, sessionId) => stopVideoPlayback(deviceId, { sessionId }),
  );
  const key = (source?: Pick<VideoSource, 'app' | 'stream'> | null) =>
    source ? JSON.stringify([source.app, source.stream]) : '';
  const rowKey = (source: VideoSource) => source.sourceId;
  const occupyingDevices = (source: VideoSource) =>
    source.occupied
      ? readableCameras.value.filter(
          (camera) =>
            camera.tbDeviceId !== props.deviceId &&
            camera.provider === source.provider &&
            camera.app === source.app &&
            camera.stream === source.stream,
        )
      : [];
  const dirty = computed(
    () =>
      !!selected.value &&
      (!binding.value ||
        selected.value.app !== binding.value.streamApp ||
        selected.value.stream !== binding.value.streamId ||
        (selected.value.mediaServerId || '') !== (binding.value.mediaServerId || '') ||
        !binding.value.enabled),
  );
  const busy = computed(() => saving.value || loading.value);
  const columns = [
    { title: '源名称', dataIndex: 'name', key: 'name' },
    { title: 'app', dataIndex: 'app', key: 'app', width: 85 },
    { title: 'stream', dataIndex: 'stream', key: 'stream' },
    { title: '媒体节点', dataIndex: 'mediaServerId', key: 'node', width: 100 },
    { title: '流状态 / 占用', key: 'status', width: 170 },
    { title: '匹配', key: 'select', width: 85 },
  ];

  function confirm(title: string, content: string) {
    return new Promise<boolean>((resolve) =>
      Modal.confirm({
        title,
        content,
        okText: '确认',
        cancelText: '取消',
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      }),
    );
  }
  function errorText(cause: any) {
    const status = cause?.response?.status;
    if (status === 409) return '绑定或视频源已经变化，或已被其他设备占用。请刷新绑定和源列表后重试。';
    if (status === 403) return '没有当前设备的管理权限。';
    if (status === 503) {
      // Match known backend reasons only; upstream response bodies may contain credentials.
      const reason = cause?.response?.data?.message;
      if (reason === 'Configure VIDEO_WVP_OWNER_TENANT_ID before managing video sources')
        return '当前后端仍使用旧版视频目录规则，请更新并重启后端后刷新页面。无需配置视频目录所属租户。';
      if (reason === 'WVP source catalog is unavailable')
        return '视频目录组件尚未就绪，请联系平台管理员检查后端视频组件启动状态。';
      if (reason === 'WVP video integration is disabled')
        return '视频接入尚未启用，请联系平台管理员检查视频服务启动状态。';
      if (reason === 'VIDEO_WVP_PASSWORD is not configured')
        return '视频平台接入配置不完整，请联系平台管理员检查 WVP 登录配置。';
      return '视频源目录或视频服务当前不可用，请稍后重试或联系平台管理员检查连接。解绑不会删除平台中的源。';
    }
    return '视频服务请求失败，请检查平台连接后重试。当前绑定保留。';
  }
  function destroyPlayer() {
    hls?.destroy();
    hls = undefined;
    const video = videoElement.value;
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    playerReady.value = false;
  }
  function stopPreview() {
    previewGeneration++;
    playerKey.value++;
    leases.reset();
    currentLeases.reset();
    if (expiryTimer) clearTimeout(expiryTimer);
    expiryTimer = undefined;
    if (firstFrameTimer) clearTimeout(firstFrameTimer);
    firstFrameTimer = undefined;
    destroyPlayer();
    playback.value = undefined;
    previewLoading.value = false;
    verified.value = false;
    verifiedSource.value = '';
    previewError.value = '';
    autoplayBlocked.value = false;
  }
  function selectSource(source: VideoSource) {
    stopPreview();
    selected.value = source;
  }
  function frameReady(event?: Event) {
    if (event && event.target !== videoElement.value) return;
    if (playback.value) {
      playerReady.value = true;
      if (firstFrameTimer) clearTimeout(firstFrameTimer);
      firstFrameTimer = undefined;
    }
  }
  function playerError(event?: Event) {
    if (event && event.target !== videoElement.value) return;
    if (!playback.value) return;
    if (event) {
      console.warn('[VideoBinding] Media element failed', {
        code: videoElement.value?.error?.code,
        readyState: videoElement.value?.readyState,
      });
    }
    stopPreview();
    previewError.value = '预览无法播放。请检查视频源状态、HLS 和浏览器编码兼容性；本次预览未通过验证。';
  }
  function playerStarted(event?: Event) {
    if (event && event.target !== videoElement.value) return;
    if (playback.value) autoplayBlocked.value = false;
  }
  async function preview(source: VideoSource) {
    if (busy.value) return;
    await startPreview(source.name, key(source), 'source', () => leases.preview(props.deviceId, source));
  }
  async function previewCurrentBinding() {
    const current = binding.value;
    if (!current || !current.enabled || busy.value) return;
    const deviceId = props.deviceId;
    await startPreview(
      currentSource.value?.name || current.streamId,
      key({ app: current.streamApp, stream: current.streamId }),
      'current',
      () => currentLeases.preview(deviceId, null),
    );
  }
  async function startPreview(
    name: string,
    sourceKey: string,
    kind: 'source' | 'current',
    acquire: () => Promise<VideoPlaybackInfo | undefined>,
  ) {
    stopPreview();
    const ticket = previewGeneration;
    previewName.value = name;
    previewKind.value = kind;
    previewLoading.value = true;
    try {
      await nextTick();
      if (ticket !== previewGeneration) return;
      previewPanel.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      const result = await acquire();
      if (!result || ticket !== previewGeneration) return;
      if (
        result.protocol !== 'hls' ||
        !/^\/video-stream\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/hls\.m3u8$/.test(result.url)
      ) {
        throw new Error('Unsupported playback descriptor');
      }
      playback.value = result;
      verifiedSource.value = sourceKey;
      await nextTick();
      if (ticket !== previewGeneration) return;
      const video = videoElement.value;
      if (!video) throw new Error('Player unavailable');
      const play = () => {
        if (ticket !== previewGeneration) return;
        void video.play().catch(() => {
          if (ticket === previewGeneration) autoplayBlocked.value = true;
        });
      };
      if (Hls.isSupported()) {
        const manifestPolicy = Hls.DefaultConfig.manifestLoadPolicy.default;
        hls = new Hls({
          manifestLoadPolicy: {
            default: {
              ...manifestPolicy,
              errorRetry: {
                ...manifestPolicy.errorRetry,
                maxNumRetry: 8,
                retryDelayMs: 1000,
                maxRetryDelayMs: 1000,
                // WVP can return a lease before ZLM has written its first HLS playlist.
                // Keep the lease alive while retrying the exact API URL; the first-frame timer bounds this.
                shouldRetry: (config, count, _timeout, response, retryDefault) =>
                  ticket === previewGeneration &&
                  count < config.maxNumRetry &&
                  (retryDefault || (!playerReady.value && response?.code === 404)),
              },
            },
          },
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal && ticket === previewGeneration) {
            console.warn(
              '[VideoBinding] HLS playback failed',
              JSON.stringify({
                type: data.type,
                details: data.details,
                status: data.response?.code,
                mediaErrorCode: video.error?.code,
              }),
            );
            playerError();
          }
        });
        hls.on(Hls.Events.MANIFEST_PARSED, play);
        hls.attachMedia(video);
        hls.loadSource(result.url);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = result.url;
        play();
      } else throw new Error('Browser does not support HLS');
      firstFrameTimer = setTimeout(() => {
        if (ticket !== previewGeneration || playerReady.value) return;
        stopPreview();
        previewError.value = '播放会话已建立，但未能加载视频画面。请检查源状态、HLS 代理和浏览器编码兼容性后重试。';
      }, 25000);
      expiryTimer = setTimeout(
        () => {
          stopPreview();
          previewError.value = '预览会话已到期，请重新预览。';
        },
        Math.max(0, Math.min(180000, result.expiresAt - Date.now())),
      );
    } catch (cause) {
      if (ticket !== previewGeneration) return;
      stopPreview();
      previewError.value = errorText(cause);
    } finally {
      if (ticket === previewGeneration) previewLoading.value = false;
    }
  }
  async function fetchSources() {
    const ticket = ++catalogGeneration;
    catalogLoading.value = true;
    catalogError.value = '';
    readableCameras.value = [];
    try {
      const result = await getVideoSources(props.deviceId, page.value, search.value);
      if (ticket !== catalogGeneration) return;
      sources.value = result.data;
      total.value = result.total;
      if (result.data.some((source) => source.occupied)) {
        // Existing API filters by tenant and Device READ; never infer an inaccessible owner.
        const cameras = await getVideoCameras().catch(() => []);
        if (ticket !== catalogGeneration) return;
        readableCameras.value = cameras;
      }
    } catch (cause) {
      if (ticket !== catalogGeneration) return;
      sources.value = [];
      catalogError.value = errorText(cause);
    } finally {
      if (ticket === catalogGeneration) catalogLoading.value = false;
    }
  }
  function searchSources() {
    page.value = 0;
    void fetchSources();
  }
  function changePage(value: number) {
    page.value = value - 1;
    void fetchSources();
  }
  async function canLeave() {
    if (saving.value) return false;
    if (dirty.value && !(await confirm('放弃未保存的匹配？', '所选视频源尚未保存，离开会丢弃本次选择。'))) return false;
    stopPreview();
    return true;
  }
  async function cancelEdit() {
    if (!(await canLeave())) return;
    selected.value = null;
    editing.value = false;
  }
  async function reload() {
    if (!(await canLeave())) return;
    await load();
  }
  async function load() {
    const ticket = ++loadGeneration;
    loading.value = true;
    loaded.value = false;
    error.value = '';
    selected.value = null;
    try {
      const result = await getManagedVideoBinding(props.deviceId);
      if (ticket !== loadGeneration) return;
      binding.value = result.binding;
      currentSource.value = result.source;
      sourceMessage.value = result.message || '';
      editing.value = !result.binding;
      loaded.value = true;
      void fetchSources();
    } catch (cause) {
      if (ticket === loadGeneration) error.value = errorText(cause);
    } finally {
      if (ticket === loadGeneration) loading.value = false;
    }
  }
  async function save() {
    const source = selected.value;
    if (!source || !dirty.value || busy.value) return;
    saving.value = true;
    if (
      (!verified.value || verifiedSource.value !== key(source)) &&
      !(await confirm('保存尚未验证的视频源？', '尚未确认画面与监控位置一致。可以先保存，但上线使用前仍需试播验证。'))
    ) {
      saving.value = false;
      return;
    }
    error.value = '';
    try {
      const saved = await saveManagedVideoBinding(props.deviceId, {
        sourceId: source.sourceId,
        app: source.app,
        stream: source.stream,
        expectedUpdatedTime: binding.value?.updatedTime || 0,
        expectedBindingId: binding.value?.id,
      });
      binding.value = saved;
      currentSource.value = source;
      selected.value = null;
      editing.value = false;
      sourceMessage.value = '';
      stopPreview();
      message.success('视频绑定已保存。已有大屏视频点位可点击播放。');
      await fetchSources();
    } catch (cause) {
      error.value = errorText(cause);
    } finally {
      saving.value = false;
    }
  }
  async function unbind() {
    const current = binding.value;
    if (!current || busy.value) return;
    saving.value = true;
    if (!(await confirm('解除视频绑定？', '设备、历史数据和地图点位保留；视频入口将显示未绑定。'))) {
      saving.value = false;
      return;
    }
    error.value = '';
    try {
      await deleteManagedVideoBinding(props.deviceId, current);
      stopPreview();
      binding.value = null;
      currentSource.value = null;
      selected.value = null;
      editing.value = true;
      sourceMessage.value = '';
      page.value = 0;
      search.value = '';
      message.success('视频绑定已解除');
      await fetchSources();
    } catch (cause) {
      error.value = errorText(cause);
    } finally {
      saving.value = false;
    }
  }
  watch(
    () => props.deviceId,
    () => {
      stopPreview();
      page.value = 0;
      search.value = '';
      void load();
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    loadGeneration++;
    catalogGeneration++;
    stopPreview();
  });
  defineExpose({ canLeave });
</script>

<style scoped>
  .binding-card {
    padding: 20px;
    margin-top: 16px;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
  }
  .binding-card h3 {
    font-size: 16px;
    margin-bottom: 12px;
  }
  .binding-card p {
    color: #666;
    margin: 10px 0;
  }
  .draft-card {
    padding: 16px;
    margin-top: 16px;
    background: #f5f8ff;
    border-radius: 6px;
  }
  .preview-player {
    width: 100%;
    max-height: 400px;
    min-height: 200px;
    background: #111;
  }
  .source-owner {
    margin-top: 4px;
    overflow-wrap: anywhere;
  }
  .source-owner small {
    display: block;
    color: #666;
  }
</style>
