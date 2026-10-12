<template>
  <PageWrapper title="SCADA 符号编辑与运行">
    <Alert v-if="error" :message="error" type="error" class="my-2" /><Alert
      v-if="notice"
      :message="notice"
      type="info"
      class="my-2"
    />
    <div class="flex gap-2 my-3"
      ><Button :loading="loading" :disabled="busy" @click="load">重新读取</Button>
      <Popconfirm title="保存SVG与元数据？文件和标题为独立请求，失败可能部分完成。" @confirm="save"
        ><Button type="primary" :disabled="busy || loading || !editable || !metadata">保存</Button></Popconfirm
      >
      <Button :disabled="!metadata || busy" @click="exportSvg">导出 SVG</Button>
      <Upload :before-upload="importSvg" accept=".svg" :show-upload-list="false" :disabled="busy"
        ><Button :disabled="busy">导入本地SVG草稿</Button></Upload
      >
    </div>
    <p
      >预览执行导入函数，但禁止网络与同源访问。循环脚本仍可能卡住浏览器；仅运行可信符号。绑定测试默认只读，写入逐次确认。保存保留未知元数据，移除SVG原生脚本、事件和外部链接。</p
    >
    <div v-if="metadata" class="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <div>
        <Sandbox
          :key="runtimeKey"
          ref="sandbox"
          :svg="previewSvg"
          :metadata="previewMetadata"
          :values="values"
          :properties="properties"
          :unit-system="unitSystem"
          @action="onAction"
          @conditions="conditions = $event"
        />
        <Button :disabled="busy || live" @click="preview">更新沙箱预览（当前草稿）</Button
        ><Button :disabled="busy" class="mx-2" @click="stop">停止绑定测试并重建预览</Button> <h4 class="mt-3">模拟值</h4
        ><ObjectEditor v-model:value="values" :disabled="busy || live" /> <h4>动态属性</h4
        ><DynamicProperties
          :value="properties"
          :definitions="metadata.properties"
          :conditions="conditions"
          :disabled="busy"
        />
        <p>密码属性不传入执行沙箱；单位系统影响原生unitSymbol与convertUnitValue。</p>
        <Select
          v-model:value="unitSystem"
          :options="['METRIC', 'IMPERIAL', 'HYBRID'].map((value) => ({ value }))"
          :disabled="busy || live"
        />
      </div>
      <Tabs :destroy-inactive-tab-pane="true">
        <Tabs.TabPane key="metadata" tab="符号元数据"
          ><ObjectEditor
            v-model:value="metadata"
            :schema="metadataSchema"
            :disabled="busy || live || !editable"
            secret
          />
          <p>当前SVG标签：{{ detectedTags.join('、') || '无' }}</p
          ><Button :disabled="busy || live || !editable" @click="syncTags">补入未配置SVG标签</Button>
          <p
            >fieldset/array等复杂定义及未知字段可在完整JSON中配置。转换函数支持当前平台JS_MODULE资源；外部脚本URL和完整仪表盘导航配置保留，但此宿主禁止外部网络与仪表盘状态。</p
          >
        </Tabs.TabPane>
        <Tabs.TabPane key="svg" tab="SVG 源码"
          ><Input.TextArea v-model:value="svg" :rows="24" :disabled="busy || live || !editable" /><p
            >用 tb:tag="名称" 绑定标签；预览时过滤主动内容与外部资源。</p
          ></Tabs.TabPane
        >
        <Tabs.TabPane key="bindings" tab="绑定测试">
          <Select
            v-model:value="binding.entityType"
            :disabled="live || busy"
            :options="[
              { value: 'DEVICE', label: '设备' },
              { value: 'ASSET', label: '资产' },
            ]"
            style="width: 120px"
          />
          <RemoteSelector v-model:value="binding.id" :source="bindingSource" :disabled="live || busy" />
          <p>属性、遥测、告警每5秒更新，10分钟自动停止。取值RPC须单独确认；不自动重发。</p>
          <Button :disabled="busy || live" @click="start">启动只读绑定测试</Button
          ><Button :disabled="!live || busy" class="mx-2" @click="refreshValues">手动刷新</Button>
          <Checkbox v-model:checked="allowActions" :disabled="!live || busy">允许提出写入动作（每次确认）</Checkbox>
          <Select
            v-model:value="readRpcId"
            :options="
              metadata.behavior
                .filter((b) => b.type === 'value' && bindings[b.id]?.action === 'EXECUTE_RPC')
                .map((b) => ({ value: b.id, label: b.name }))
            "
            style="width: 200px"
          />
          <Popconfirm title="执行所选取值RPC？" @confirm="readRpc"
            ><Button :disabled="!live || !readRpcId || busy">执行取值RPC</Button></Popconfirm
          >
          <div v-for="b in metadata.behavior" :key="b.id" class="border p-3 my-3"
            ><strong>{{ b.name }}（{{ b.id }} / {{ b.type }}）</strong>
            <ObjectEditor
              v-model:value="bindings[b.id]"
              :schema="b.type === 'value' ? getSettingsSchema : b.type === 'action' ? setSettingsSchema : undefined"
              :disabled="live || busy"
            />
          </div>
        </Tabs.TabPane>
      </Tabs>
    </div>
    <Modal
      :open="!!pendingAction"
      title="确认SCADA动作"
      :confirm-loading="busy"
      :closable="!busy"
      :keyboard="!busy"
      :mask-closable="false"
      :cancel-button-props="{ disabled: busy }"
      @ok="performAction"
      @cancel="cancelAction"
    >
      <p>实体：{{ binding.entityType }} / {{ binding.id }}</p
      ><p>行为：{{ pendingAction?.behaviorId }}；按主页面当前绑定配置提交。</p>
      <SecretTextArea :value="JSON.stringify(pendingAction?.value)" disabled />
    </Modal>
  </PageWrapper>
</template>
<script setup lang="ts">
  import { ref, computed, watch, onBeforeUnmount } from 'vue';
  import { useRoute } from 'vue-router';
  import { Alert, Button, Tabs, Input, Select, Checkbox, Upload, Popconfirm, Modal } from 'ant-design-vue';
  import { PageWrapper } from '/@/components/Page';
  import Sandbox from './Sandbox.vue';
  import DynamicProperties from './DynamicProperties.vue';
  import ObjectEditor from '/@/views/tb/components/ObjectEditor.vue';
  import RemoteSelector from '/@/views/tb/components/RemoteSelector.vue';
  import SecretTextArea from '/@/views/tb/components/SecretTextArea.vue';
  import { getImageInfo, getSvg, updateImageContent, updateImageInfo } from '/@/api/tb/images';
  import { getDeviceById, getTenantDeviceInfoList } from '/@/api/tb/device';
  import { getDeviceProfileById } from '/@/api/tb/deviceProfile';
  import { getAssetById, getTenantAssetInfoList } from '/@/api/tb/asset';
  import {
    getAttributes,
    getAttributesByScope,
    getLatestTimeseries,
    saveEntityAttributesV1,
    saveEntityTelemetry,
  } from '/@/api/tb/telemetry';
  import { getAlarmInfoByEntity } from '/@/api/tb/alarm';
  import { rpcSendTwoway, getPersistedRpc } from '/@/api/tb/rpc';
  import { useUserStore } from '/@/store/modules/user';
  import { isVideoProfile } from '/@/utils/tb/deviceOnboarding';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { ManagementSession } from '/@/utils/tb/managementSession';
  import { latestValues } from '/@/utils/tb/managementTelemetry';
  import {
    symbolMetadata,
    serializeSymbol,
    sanitizeSymbol,
    symbolTags,
    validateMetadata,
    metadataSchema,
    defaultGet,
    defaultSet,
    defaultProperties,
    getSettingsSchema,
    setSettingsSchema,
  } from '/@/utils/tb/scada';
  import { scadaBindingPlan } from '/@/utils/tb/scadaBinding';
  import { downloadByData } from '/@/utils/file/download';
  import { validateObjectDraft } from '/@/utils/tb/objectDraft';
  const route = useRoute(),
    store = useUserStore(),
    session = new ManagementSession();
  const svg = ref(''),
    metadata = ref<any>(),
    imageInfo = ref<any>(),
    error = ref(''),
    notice = ref(''),
    busy = ref(false),
    loading = ref(false),
    sandbox = ref<any>();
  const previewSvg = ref(''),
    previewMetadata = ref<any>({ tags: [], behavior: [], properties: [] }),
    values = ref<any>({}),
    properties = ref<any>({}),
    conditions = ref<any>({}),
    bindings = ref<any>({}),
    unitSystem = ref('METRIC');
  const binding = ref<any>({ entityType: 'DEVICE', id: '' }),
    live = ref(false),
    allowActions = ref(false),
    pendingAction = ref<any>(),
    readRpcId = ref(''),
    runtimeKey = ref(0);
  let timer: ReturnType<typeof setTimeout> | undefined,
    started = 0,
    readBusy = false;
  const type = computed(() => String(route.params.type) as 'system' | 'tenant'),
    key = computed(() => String(route.params.key));
  const editable = computed(
    () => store.getUserInfo.authority === (type.value === 'system' ? 'SYS_ADMIN' : 'TENANT_ADMIN'),
  );
  const detectedTags = computed(() => {
    try {
      return symbolTags(svg.value);
    } catch {
      return [];
    }
  });
  const bindingSource = computed(() =>
    binding.value.entityType === 'DEVICE' ? getTenantDeviceInfoList : getTenantAssetInfoList,
  );
  function stop() {
    clearTimeout(timer);
    session.next();
    live.value = false;
    allowActions.value = false;
    readBusy = false;
    busy.value = false;
    pendingAction.value = undefined;
    runtimeKey.value++;
  }
  async function load() {
    stop();
    const ticket = session.current();
    loading.value = true;
    error.value = '';
    metadata.value = undefined;
    svg.value = '';
    values.value = {};
    properties.value = {};
    bindings.value = {};
    imageInfo.value = undefined;
    try {
      if (!['system', 'tenant'].includes(type.value) || !key.value) throw new Error('资源路径无效');
      const [info, text] = await session.wait(
        Promise.all([
          getImageInfo(type.value, encodeURIComponent(key.value)),
          getSvg(type.value, encodeURIComponent(key.value)),
        ]),
        ticket,
      );
      imageInfo.value = info;
      svg.value = typeof text === 'string' ? text : JSON.stringify(text);
      metadata.value = symbolMetadata(svg.value);
      metadata.value.title ||= info.title;
      preview();
    } catch {
      if (session.active(ticket)) error.value = '符号资源读取或解析失败';
    } finally {
      if (session.active(ticket)) loading.value = false;
    }
  }
  function preview() {
    try {
      validateObjectDraft(metadata.value, values.value, properties.value, bindings.value);
      validateMetadata(metadata.value);
      previewSvg.value = sanitizeSymbol(svg.value);
      previewMetadata.value = cloneDraft(metadata.value);
      values.value = Object.fromEntries(
        metadata.value.behavior
          .filter((b) => b.type === 'value')
          .map((b) => [b.id, values.value[b.id] ?? defaultGet(b).defaultValue]),
      );
      properties.value = { ...defaultProperties(metadata.value.properties), ...properties.value };
      bindings.value = Object.fromEntries(
        metadata.value.behavior.map((b) => [
          b.id,
          bindings.value[b.id] ||
            (b.type === 'value'
              ? defaultGet(b)
              : b.type === 'action'
                ? defaultSet(b)
                : cloneDraft(b.defaultWidgetActionSettings || { type: 'doNothing' })),
        ]),
      );
      error.value = '';
    } catch (e) {
      error.value = (e as Error).message;
    }
  }
  function syncTags() {
    for (const tag of detectedTags.value)
      if (!metadata.value.tags.some((t) => t.tag === tag)) metadata.value.tags.push({ tag });
  }
  async function save() {
    if (busy.value || !editable.value || !metadata.value) return;
    const ticket = session.current();
    busy.value = true;
    error.value = '';
    let fileSaved = false;
    try {
      validateObjectDraft(metadata.value);
      const text = serializeSymbol(sanitizeSymbol(svg.value), metadata.value),
        record = cloneDraft(imageInfo.value);
      await session.wait(
        updateImageContent(type.value, key.value, new Blob([text], { type: 'image/svg+xml' })),
        ticket,
      );
      fileSaved = true;
      svg.value = text;
      record.title = metadata.value.title;
      record.link = `/api/images/${type.value}/${encodeURIComponent(key.value)}`;
      await session.wait(updateImageInfo(record), ticket);
      imageInfo.value = await session.wait(getImageInfo(type.value, encodeURIComponent(key.value)), ticket);
      notice.value = 'SVG和元数据已保存';
      preview();
    } catch {
      if (session.active(ticket))
        error.value = fileSaved
          ? 'SVG已保存，但标题更新/回读失败，请重新读取确认；不要重复上传创建新资源'
          : '符号保存失败，请检查资源权限与元数据';
    } finally {
      if (session.active(ticket)) busy.value = false;
    }
  }
  function exportSvg() {
    try {
      downloadByData(
        serializeSymbol(svg.value, metadata.value),
        (metadata.value.title || 'scada') + '.svg',
        'image/svg+xml',
      );
    } catch (e) {
      error.value = (e as Error).message;
    }
  }
  async function importSvg(file: File) {
    const ticket = session.current();
    try {
      if (file.size > 2_000_000) throw new Error();
      const text = await session.wait(file.text(), ticket),
        m = symbolMetadata(text);
      if (!m.title) m.title = file.name.replace(/\.svg$/i, '');
      stop();
      svg.value = text;
      metadata.value = m;
      properties.value = {};
      values.value = {};
      bindings.value = {};
      preview();
    } catch {
      if (session.active(ticket)) error.value = '导入失败，请使用2MB以内的合法SVG';
    }
    return false;
  }
  async function guard(ticket: number) {
    scadaBindingPlan(binding.value, { action: 'DO_NOTHING' }, 'read');
    if (binding.value.entityType === 'DEVICE') {
      const d = await session.wait(getDeviceById(binding.value.id), ticket);
      const p = await session.wait(getDeviceProfileById(d.deviceProfileId!.id), ticket);
      if (isVideoProfile(p)) throw new Error('摄像头控制必须使用Video API，不能使用普通设备绑定测试');
    } else await session.wait(getAssetById(binding.value.id), ticket);
  }
  async function start() {
    if (busy.value || live.value) return;
    const ticket = session.current();
    busy.value = true;
    error.value = '';
    try {
      validateObjectDraft(metadata.value, bindings.value, values.value, properties.value);
      if (store.getUserInfo.authority !== 'TENANT_ADMIN') throw new Error('绑定测试仅供租户管理员');
      await guard(ticket);
      live.value = true;
      started = Date.now();
      busy.value = false;
      await refreshValues();
    } catch (e) {
      if (session.active(ticket)) {
        error.value = (e as Error).message;
        busy.value = false;
      }
    }
  }
  async function rpc(settings: any, params: any, ticket: number) {
    const r = await session.wait(
      rpcSendTwoway(binding.value.id, {
        method: settings.method,
        params,
        timeout: settings.requestTimeout,
        persistent: !!settings.requestPersistent,
      }),
      ticket,
    );
    if (!r?.rpcId) return r;
    const deadline = Date.now() + settings.requestTimeout;
    while (Date.now() < deadline) {
      await session.wait(
        new Promise<void>((resolve) => setTimeout(resolve, settings.persistentPollingInterval)),
        ticket,
      );
      const state = await session.wait(getPersistedRpc(r.rpcId), ticket);
      if (state.status === 'SUCCESSFUL') return state.response;
      if (['FAILED', 'EXPIRED', 'TIMEOUT', 'DELETED'].includes(state.status)) throw new Error('持久RPC未成功');
    }
    throw new Error('持久RPC仍在执行或超时，请从设备持久RPC页查询结果；不要自动重发');
  }
  async function valueFor(b: any, s: any, ticket: number, allowRpc = false) {
    const plan = scadaBindingPlan(binding.value, s, 'read');
    let value = s.defaultValue;
    if (plan.action === 'EXECUTE_RPC') {
      if (!allowRpc) return value;
      value = await rpc(s.executeRpc, null, ticket);
    } else if (plan.action === 'GET_ATTRIBUTE') {
      const rows = await session.wait(
        s.getAttribute.scope
          ? getAttributesByScope(binding.value, s.getAttribute.scope, { keys: plan.config.key })
          : getAttributes(binding.value, plan.config.key),
        ticket,
      );
      value = rows.find((v) => v.key === plan.config.key)?.value ?? s.defaultValue;
    } else if (plan.action === 'GET_TIME_SERIES') {
      const data = await session.wait(getLatestTimeseries(binding.value, plan.config.key, true), ticket);
      value = latestValues(data)[plan.config.key] ?? s.defaultValue;
    } else if (plan.action === 'GET_ALARM_STATUS') {
      const data = await session.wait(
        getAlarmInfoByEntity(
          {
            page: 0,
            pageSize: 1,
            statusList: ['ACTIVE'] as any,
            severityList: s.getAlarmStatus?.severityList || undefined,
            typeList: s.getAlarmStatus?.typeList || undefined,
          },
          binding.value.entityType,
          binding.value.id,
        ),
        ticket,
      );
      value = data.totalElements > 0;
    }
    if (plan.action === 'DO_NOTHING') return value;
    return session.wait(
      sandbox.value.convert(
        'read',
        value,
        cloneDraft(s.dataToValue || { type: 'NONE', compareToValue: true }),
        b.valueType,
      ),
      ticket,
    );
  }
  async function refreshValues() {
    if (!live.value || readBusy || busy.value) return;
    const ticket = session.current();
    readBusy = true;
    error.value = '';
    clearTimeout(timer);
    try {
      await guard(ticket);
      const next = { ...values.value };
      for (const b of previewMetadata.value.behavior.filter((b) => b.type === 'value')) {
        next[b.id] = await valueFor(b, cloneDraft(bindings.value[b.id]), ticket);
      }
      if (session.active(ticket)) values.value = next;
    } catch (e) {
      if (session.active(ticket)) error.value = (e as Error).message || '绑定读取失败';
    } finally {
      if (session.active(ticket)) {
        readBusy = false;
        if (live.value && Date.now() - started < 600000) timer = setTimeout(refreshValues, 5000);
        else if (live.value) {
          stop();
          notice.value = '绑定测试已达到10分钟上限';
        }
      }
    }
  }
  async function readRpc() {
    if (!live.value || busy.value || readBusy || !readRpcId.value) return;
    const ticket = session.current();
    busy.value = true;
    try {
      await guard(ticket);
      const b = previewMetadata.value.behavior.find((b) => b.id === readRpcId.value && b.type === 'value');
      if (!b) throw new Error('取值行为不存在');
      values.value[b.id] = await valueFor(b, cloneDraft(bindings.value[b.id]), ticket, true);
    } catch (e) {
      if (session.active(ticket)) error.value = (e as Error).message;
    } finally {
      if (session.active(ticket)) busy.value = false;
    }
  }
  function onAction(action: any) {
    if (!live.value || !allowActions.value) {
      notice.value = '模拟预览：' + action.behaviorId + '（未写入）';
      sandbox.value?.actionResult(action.requestId, true, action.generation);
      return;
    }
    if (pendingAction.value || busy.value) {
      sandbox.value?.actionResult(action.requestId, false, action.generation);
      return;
    }
    const b = previewMetadata.value.behavior.find((b) => b.id === action.behaviorId);
    if (!b || b.type !== 'action') {
      notice.value = '独立宿主不执行完整仪表盘部件动作；原设置保留';
      sandbox.value?.actionResult(action.requestId, false, action.generation);
      return;
    }
    pendingAction.value = cloneDraft(action);
  }
  function cancelAction() {
    if (busy.value) return;
    const action = pendingAction.value;
    if (action) sandbox.value?.actionResult(action.requestId, false, action.generation);
    pendingAction.value = undefined;
  }
  async function performAction() {
    if (busy.value || !live.value || !allowActions.value || !pendingAction.value) return;
    const ticket = session.current(),
      action = cloneDraft(pendingAction.value);
    busy.value = true;
    error.value = '';
    try {
      await guard(ticket);
      const b = previewMetadata.value.behavior.find((b) => b.id === action.behaviorId && b.type === 'action');
      if (!b) throw new Error('行为已失效');
      const s = cloneDraft(bindings.value[b.id]),
        plan = scadaBindingPlan(binding.value, s, 'write');
      const data = await session.wait(
        sandbox.value.convert('write', action.value, cloneDraft(s.valueToData || { type: 'VALUE' })),
        ticket,
      );
      if (JSON.stringify(data ?? null).length > 64000) throw new Error('动作数据超出64KB');
      if (plan.action === 'EXECUTE_RPC') await rpc(s.executeRpc, data, ticket);
      else if (plan.action === 'SET_ATTRIBUTE')
        await session.wait(
          saveEntityAttributesV1(binding.value, plan.config.scope, { [plan.config.key]: data }),
          ticket,
        );
      else
        await session.wait(
          saveEntityTelemetry(binding.value, { ts: Date.now(), values: { [plan.config.key]: data } }),
          ticket,
        );
      sandbox.value?.actionResult(action.requestId, true, action.generation);
      pendingAction.value = undefined;
      notice.value = '动作请求已完成';
    } catch (e) {
      if (session.active(ticket)) {
        sandbox.value?.actionResult(action.requestId, false, action.generation);
        pendingAction.value = undefined;
        error.value = (e as Error).message || '动作失败，请核对结果再决定是否重试';
      }
    } finally {
      if (session.active(ticket)) busy.value = false;
    }
  }
  watch([type, key], load, { immediate: true });
  onBeforeUnmount(() => {
    stop();
    svg.value = '';
    metadata.value = undefined;
    values.value = {};
    properties.value = {};
    bindings.value = {};
  });
</script>
