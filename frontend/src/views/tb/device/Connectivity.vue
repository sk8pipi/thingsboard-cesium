<template>
  <Alert v-if="error" :message="error" type="error" class="my-3" />
  <template v-if="device && allowed">
    <Space>
      <Button @click="loadCommands" :loading="busy">获取接入命令</Button>
      <Button v-if="device.additionalInfo?.gateway" @click="download" :loading="busy">下载网关 Docker Compose</Button>
      <Button @click="check" :disabled="checking">开始连接检查</Button>
      <Button v-if="checking" @click="stopCheck">停止检查</Button>
    </Space>
    <p>接入命令包含设备凭证；只在需要时获取，离开页面后清除。</p>
    <div v-for="entry in commands" :key="entry.name" class="my-3">
      <strong>{{ entry.name }}</strong
      ><Button size="small" class="ml-3" @click="copy(entry.command)">复制</Button>
      <pre class="bg-gray-100 p-3 overflow-auto whitespace-pre-wrap">{{ entry.command }}</pre>
    </div>
    <Alert v-if="status" :message="status" :type="checked ? 'success' : 'info'" />
    <p v-if="received.length">本次检查收到的遥测键：{{ received.join('、') }}</p>
    <p v-if="device.additionalInfo?.gateway">子设备应由网关发布 v1/gateway/connect 接入；网关协议示例见“API”页签。</p>
  </template>
  <Alert v-else-if="device" message="摄像头使用视频绑定与 Video API 管理，不生成设备凭证接入示例。" />
</template>
<script setup lang="ts">
  import { ref, watch, onBeforeUnmount } from 'vue';
  import { Alert, Button, Space, message } from 'ant-design-vue';
  import { getDeviceInfoById, getDeviceConnectivity, downloadGatewayCompose } from '/@/api/tb/device';
  import { getDeviceProfileInfoById } from '/@/api/tb/deviceProfile';
  import { getLatestTimeseries } from '/@/api/tb/telemetry';
  import { isVideoProfile } from '/@/utils/tb/deviceOnboarding';
  const props = defineProps<{ deviceId: string }>();
  const device = ref<any>(),
    allowed = ref(false),
    commands = ref<{ name: string; command: string }[]>([]);
  const error = ref(''),
    busy = ref(false),
    checking = ref(false),
    checked = ref(false),
    status = ref(''),
    received = ref<string[]>([]);
  let generation = 0,
    checkGeneration = 0,
    timer: ReturnType<typeof setTimeout> | undefined,
    started = 0;
  function stopCheck() {
    checkGeneration++;
    checking.value = false;
    clearTimeout(timer);
  }
  function clear() {
    generation++;
    stopCheck();
    commands.value = [];
    device.value = undefined;
    allowed.value = false;
    busy.value = false;
    status.value = '';
  }
  watch(
    () => props.deviceId,
    async (id) => {
      clear();
      error.value = '';
      checked.value = false;
      received.value = [];
      const current = generation;
      try {
        const data = await getDeviceInfoById(id);
        const profile = await getDeviceProfileInfoById(data.deviceProfileId!.id);
        if (current !== generation) return;
        device.value = data;
        allowed.value = !isVideoProfile(profile);
      } catch {
        if (current === generation) error.value = '设备接入信息加载失败';
      }
    },
    { immediate: true },
  );
  function flatten(value: any, name = ''): { name: string; command: string }[] {
    if (typeof value === 'string') return [{ name, command: value }];
    if (Array.isArray(value)) return value.flatMap((v, i) => flatten(v, `${name} ${i + 1}`));
    return value && typeof value === 'object'
      ? Object.entries(value).flatMap(([k, v]) => flatten(v, name ? `${name} / ${k}` : k))
      : [];
  }
  async function loadCommands() {
    if (!allowed.value || busy.value) return;
    const current = generation;
    busy.value = true;
    error.value = '';
    try {
      const data = await getDeviceConnectivity(props.deviceId);
      if (current === generation) commands.value = flatten(data);
    } catch {
      if (current === generation) error.value = '接入命令获取失败，请检查权限、凭证及后端连接设置';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      message.success('已复制');
    } catch {
      message.error('复制失败');
    }
  }
  async function download() {
    if (!allowed.value || busy.value) return;
    const current = generation;
    busy.value = true;
    try {
      const blob = await downloadGatewayCompose(props.deviceId);
      if (current !== generation) return;
      const url = URL.createObjectURL(blob),
        link = document.createElement('a');
      link.href = url;
      link.download = 'docker-compose.yml';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (current === generation) error.value = '网关配置下载失败';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  function check() {
    if (!allowed.value) return;
    stopCheck();
    started = Date.now();
    checking.value = true;
    checked.value = false;
    received.value = [];
    error.value = '';
    status.value = '等待本次检查开始后的新遥测（最长 2 分钟）';
    poll(checkGeneration, generation);
  }
  async function poll(checkId: number, current: number) {
    try {
      const data: any = await getLatestTimeseries({ entityType: 'DEVICE', id: props.deviceId } as any);
      if (current !== generation || checkId !== checkGeneration) return;
      const keys = Object.entries(data)
        .filter(([, v]: any) => Array.isArray(v) && v.some((d) => d.ts >= started))
        .map(([k]) => k);
      if (keys.length) {
        received.value = keys;
        checked.value = true;
        status.value = '已收到本次检查开始后的遥测';
        stopCheck();
        return;
      }
      status.value = '尚未收到本次检查的新遥测；历史在线状态不代表本次接入成功';
    } catch {
      if (current === generation && checkId === checkGeneration) {
        error.value = '连接检查查询失败，请重试';
        stopCheck();
        return;
      }
    }
    if (current !== generation || checkId !== checkGeneration) return;
    if (Date.now() - started >= 120000) {
      status.value = '检查超时，未收到新遥测';
      stopCheck();
      return;
    }
    timer = setTimeout(() => poll(checkId, current), 3000);
  }
  onBeforeUnmount(clear);
</script>
