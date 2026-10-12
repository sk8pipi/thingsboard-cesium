<template>
  <PageWrapper title="网关管理">
    <p>分页搜索设备目录，每页只展示标记为网关的普通设备。配置下发与设备回报分别展示，保存不代表已应用。</p>
    <RemoteSelector v-model:value="gatewayId" :source="source" :disabled="busy" />
    <div class="flex gap-3 my-3"
      ><Button :loading="busy" :disabled="!gatewayId" @click="reload">读取配置与状态</Button><span>{{ state }}</span
      ><span>客户端版本：{{ clientVersion || '未回报' }}</span></div
    >
    <Alert v-if="error" :message="error" type="error" class="my-2" /><Alert
      v-if="notice"
      :message="notice"
      type="info"
      class="my-2"
    />
    <Tabs v-if="loaded" :destroy-inactive-tab-pane="true">
      <Tabs.TabPane key="general" tab="通用配置">
        <Radio.Group v-model:value="protocol" :disabled="busy"
          ><Radio.Button value="grouped">分组属性协议</Radio.Button
          ><Radio.Button value="legacy">旧 Base64 协议</Radio.Button></Radio.Group
        >
        <p>按现有属性识别；两套协议并存，切换不会自动转换或覆盖另一套配置。</p>
        <template v-if="protocol === 'grouped'">
          <ObjectEditor v-model:value="general" :disabled="busy" secret />
          <p>日志字段使用实际 Python logging dict。完整 JSON 可编辑未知扩展字段，秘密默认隐藏。</p>
        </template>
        <template v-else>
          <h4>部署配置草稿（优先最新下发配置）</h4><ObjectEditor v-model:value="legacy" :disabled="busy" secret />
          <p>设备尚未应用时，继续编辑以最新下发配置为基础；实际应用情况请核对下方设备回报。</p>
          <h4>禁用连接器草稿 configuration_drafts</h4><ObjectEditor v-model:value="drafts" :disabled="busy" secret />
          <Input v-model:value="legacyLevel" :disabled="busy" placeholder="RemoteLoggingLevel：INFO" />
        </template>
        <Popconfirm title="向此网关下发配置？配置与凭证为独立请求，失败可能部分生效。" @confirm="saveGeneral"
          ><Button type="primary" :disabled="busy">下发配置</Button></Popconfirm
        >
        <Popconfirm title="仅将通用配置中的认证同步为平台设备凭证？" @confirm="syncCredentials"
          ><Button :disabled="busy" class="mx-2">同步平台凭证</Button></Popconfirm
        >
        <Collapse class="my-3"
          ><Collapse.Panel key="submitted" header="旧协议已下发配置（只读）"
            ><SecretTextArea :value="JSON.stringify(submittedLegacy, null, 2)" disabled /></Collapse.Panel
          ><Collapse.Panel key="client" header="设备实际回报（只读，可能含秘密）"
            ><SecretTextArea :value="JSON.stringify(client, null, 2)" disabled /></Collapse.Panel
        ></Collapse>
      </Tabs.TabPane>
      <Tabs.TabPane key="connectors" tab="连接器">
        <Button :disabled="busy" @click="newConnector">新建连接器</Button>
        <Table :data-source="connectorRows" :columns="connectorColumns" row-key="name" :pagination="{ pageSize: 20 }">
          <template #bodyCell="{ column, record }"
            ><template v-if="column.key === 'actions'">
              <Button :disabled="busy" @click="editConnector(record)">编辑</Button>
              <Popconfirm
                :title="record.enabled ? '停用并移动到SERVER草稿？' : '启用并下发到SHARED？'"
                @confirm="toggleConnector(record)"
                ><Button :disabled="busy">{{ record.enabled ? '停用' : '启用' }}</Button></Popconfirm
              >
              <Popconfirm title="删除连接器配置及索引？" @confirm="removeConnector(record)"
                ><Button danger :disabled="busy">删除</Button></Popconfirm
              >
            </template></template
          >
        </Table>
        <Modal
          :open="!!connector"
          title="连接器配置"
          width="75%"
          :confirm-loading="busy"
          :closable="!busy"
          :keyboard="!busy"
          :mask-closable="false"
          @cancel="closeConnector"
          @ok="saveConnector"
        >
          <template v-if="connector">
            <p>六类原生默认配置随客户端版本选择；其余类型可完整编辑插件 JSON。保存保留未知字段。</p>
            <SchemaFields :value="connector" :schema="connectorSchema" :disabled="busy" />
            <Button :disabled="busy" @click="resetConnectorDefault">载入该类型原生默认配置（覆盖当前配置草稿）</Button>
            <ObjectEditor v-model:value="connector.configurationJson" :disabled="busy" secret />
          </template>
        </Modal>
      </Tabs.TabPane>
      <Tabs.TabPane key="templates" tab="连接器模板">
        <Select
          v-model:value="templateType"
          :options="connectorTypes.map((value) => ({ value }))"
          :disabled="busy"
          style="width: 180px"
          @change="readTemplates"
        />
        <Button :disabled="busy" @click="readTemplates">读取RPC参数模板</Button>
        <ObjectEditor v-model:value="templates" :disabled="busy || !templateLoaded" secret />
        <p>entries 对应 SERVER {{ templateType }}_template，元素为 name/config/type。删除条目后保存即可移除模板。</p>
        <Input v-model:value="templateName" :disabled="busy || !templateLoaded" placeholder="新模板名称" />
        <Button :disabled="busy || !templateLoaded" @click="addTemplate">保存当前RPC参数为模板草稿</Button>
        <Select
          v-model:value="selectedTemplate"
          :disabled="busy || !templateLoaded"
          :options="templates.entries.map((v, i) => ({ value: i, label: v.name }))"
          style="width: 220px"
        />
        <Button :disabled="busy || selectedTemplate == null" @click="useTemplate">加载到RPC参数</Button>
        <Button :disabled="busy || !templateLoaded" @click="saveTemplates" class="mx-2">保存模板</Button>
      </Tabs.TabPane>
      <Tabs.TabPane key="logs" tab="日志与事件">
        <Select
          v-model:value="logKey"
          :options="logKeys.map((value) => ({ value }))"
          style="width: 350px"
          :disabled="busy"
        />
        <Select
          v-model:value="hours"
          :options="[1, 6, 24, 168].map((value) => ({ value, label: value + '小时' }))"
          :disabled="busy"
        />
        <Input v-model:value="logFilter" placeholder="内容过滤（仅过滤已加载结果）" style="width: 240px" />
        <Button :disabled="busy" @click="readLogs">读取日志</Button>
        <p>每次最多2000条，按所选时间倒序读取；达到上限时缩短时间范围。日志可能包含插件业务数据，仅授权管理员查看。</p>
        <Table
          :data-source="filteredLogs"
          :columns="[
            { title: '时间', dataIndex: 'time' },
            { title: '内容', dataIndex: 'value' },
          ]"
          :pagination="{ pageSize: 50 }"
        />
      </Tabs.TabPane>
      <Tabs.TabPane key="rpc" tab="RPC 与运行信息">
        <Select
          v-model:value="rpcMethod"
          :options="gatewayMethods.map((value) => ({ value }))"
          :disabled="busy"
          style="width: 240px"
        />
        <Input v-model:value="rpcMethod" :disabled="busy" placeholder="网关命令或 type_command" class="my-2" />
        <InputNumber v-model:value="rpcTimeout" :min="1000" :max="120000" :disabled="busy" addon-after="毫秒" />
        <p
          >连接器命令使用 type_command，params 内填写
          connectorId（configurationJson.id）及方法参数；远程操作只在确认后发送。</p
        >
        <ObjectEditor v-model:value="rpcParams" :disabled="busy" secret />
        <Popconfirm title="向此网关发送该RPC？restart/reboot/update可能影响正在接入的设备。" @confirm="sendRpc"
          ><Button :disabled="busy">发送 RPC</Button></Popconfirm
        >
        <SecretTextArea :value="rpcResult" disabled />
      </Tabs.TabPane>
      <Tabs.TabPane key="children" tab="子设备"><GatewayChildren :gateway-id="gatewayId!" /></Tabs.TabPane>
    </Tabs>
  </PageWrapper>
</template>
<script setup lang="ts">
  import { ref, computed, watch, onBeforeUnmount } from 'vue';
  import {
    Alert,
    Button,
    Tabs,
    Radio,
    Input,
    InputNumber,
    Select,
    Table,
    Modal,
    Popconfirm,
    Collapse,
  } from 'ant-design-vue';
  import { PageWrapper } from '/@/components/Page';
  import RemoteSelector from '/@/views/tb/components/RemoteSelector.vue';
  import ObjectEditor from '/@/views/tb/components/ObjectEditor.vue';
  import SecretTextArea from '/@/views/tb/components/SecretTextArea.vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import GatewayChildren from '/@/views/tb/device/GatewayChildren.vue';
  import {
    getTenantDeviceInfoList,
    getDeviceById,
    getDeviceCredentialsByDeviceId,
    updateDeviceCredentials,
  } from '/@/api/tb/device';
  import { getDeviceProfileById } from '/@/api/tb/deviceProfile';
  import {
    getAttributesByScope,
    saveDeviceAttributes,
    deleteDeviceAttributes,
    getLatestTimeseries,
    getTimeseries,
  } from '/@/api/tb/telemetry';
  import { rpcSendTwoway } from '/@/api/tb/rpc';
  import { Scope } from '/@/enums/telemetryEnum';
  import { EntityType } from '/@/enums/entityTypeEnum';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { isVideoProfile } from '/@/utils/tb/deviceOnboarding';
  import { latestValues, samples } from '/@/utils/tb/managementTelemetry';
  import { ManagementSession } from '/@/utils/tb/managementSession';
  import {
    connectorTypes,
    connectorDefault,
    connectorNames,
    decodeGateway,
    encodeGateway,
    gatewayGeneralDefaults,
    validateGeneral,
    gatewayCredentials,
    validateConnector,
    gatewayConnectorRows,
    changeLegacyConnector,
    gatewayRecord,
    connectorFilename,
  } from '/@/utils/tb/gateway';
  import type { Schema } from '/@/utils/tb/schema';
  import { validateObjectDraft } from '/@/utils/tb/objectDraft';
  import { managementSecrets, maskManagementText } from '/@/utils/tb/managementRedaction';
  const gatewayId = ref<string>(),
    loaded = ref(false),
    busy = ref(false),
    error = ref(''),
    notice = ref(''),
    state = ref('状态未知'),
    clientVersion = ref('');
  const general = ref<any>({}),
    client = ref<any>({}),
    shared = ref<any>({}),
    server = ref<any>({}),
    legacy = ref<any>({}),
    submittedLegacy = ref<any>({}),
    drafts = ref<any>({}),
    legacyLevel = ref('INFO'),
    protocol = ref('grouped');
  const connector = ref<any>(),
    originalName = ref(''),
    originalEnabled = ref(false),
    templates = ref<any>({ entries: [] }),
    templateType = ref('mqtt'),
    templateLoaded = ref(false),
    templateName = ref(''),
    selectedTemplate = ref<number>();
  const logKey = ref('LOGS'),
    hours = ref(1),
    logFilter = ref(''),
    logs = ref<any[]>([]),
    rpcMethod = ref('gateway_ping'),
    rpcTimeout = ref(60000),
    rpcParams = ref<any>({}),
    rpcResult = ref('');
  const session = new ManagementSession();
  const source = async (q: any) => {
    const result = await getTenantDeviceInfoList(q);
    return {
      ...result,
      data: result.data.filter((d) => d.additionalInfo?.gateway && d.deviceProfileName !== 'camera'),
    };
  };
  const entity = () => ({ entityType: EntityType.DEVICE, id: gatewayId.value! });
  const gatewayMethods = [
    'gateway_ping',
    'gateway_stats',
    'gateway_devices',
    'gateway_version',
    'gateway_update',
    'gateway_restart',
    'gateway_reboot',
  ];
  const connectorSchema: Schema = {
    name: { label: '名称', required: true },
    type: { label: '类型', options: connectorTypes, required: true },
    configuration: { label: '配置文件名', required: true },
    configVersion: { label: '网关配置格式版本' },
    enableRemoteLogging: { label: '远程日志', kind: 'boolean' },
    logLevel: { label: '日志级别', options: ['NONE', 'DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL'] },
    sendDataOnlyOnChange: { label: '只发送变化的数据', kind: 'boolean' },
    mode: { label: '编辑模式', options: ['basic', 'advanced'] },
    key: { label: 'gRPC密钥', kind: 'secret' },
    class: { label: '自定义class' },
  };
  const connectorRows = computed(() =>
    gatewayConnectorRows(protocol.value, shared.value, server.value, client.value, legacy.value, drafts.value),
  );
  const connectorColumns = [
    { title: '名称', dataIndex: 'name' },
    { title: '类型', dataIndex: 'type' },
    { title: '启用', dataIndex: 'enabled', customRender: ({ text }: any) => (text ? '已下发启用' : '停用草稿') },
    {
      title: '设备回报',
      key: 'applied',
      customRender: ({ record }: any) =>
        record.ts != null && gatewayRecord(client.value[record.name]).ts === record.ts ? '版本已回报' : '等待/未匹配',
    },
    { title: '操作', key: 'actions' },
  ];
  const logKeys = computed(() => [
    'LOGS',
    'SERVICE_LOGS',
    'CONNECTION_LOGS',
    'STORAGE_LOGS',
    'EXTENSIONS_LOGS',
    ...connectorRows.value.flatMap((c) => [`${c.name}_LOGS`, `${c.name}_converter_LOGS`, `${c.name}_ERRORS_COUNT`]),
  ]);
  const filteredLogs = computed(() => logs.value.filter((v) => v.value.includes(logFilter.value)));
  watch(gatewayId, () => {
    session.next();
    loaded.value = false;
    busy.value = false;
    error.value = '';
    notice.value = '';
    general.value = {};
    client.value = {};
    shared.value = {};
    server.value = {};
    legacy.value = {};
    submittedLegacy.value = {};
    drafts.value = {};
    connector.value = undefined;
    templates.value = { entries: [] };
    logs.value = [];
    rpcResult.value = '';
    rpcParams.value = {};
    templateLoaded.value = false;
    templateType.value = 'mqtt';
    selectedTemplate.value = undefined;
    templateName.value = '';
    protocol.value = 'grouped';
  });
  onBeforeUnmount(() => {
    session.next();
    general.value = {};
    client.value = {};
    shared.value = {};
    server.value = {};
    legacy.value = {};
    submittedLegacy.value = {};
    drafts.value = {};
    connector.value = undefined;
    rpcParams.value = {};
    rpcResult.value = '';
  });
  async function guard(ticket: number) {
    const d = await session.wait(getDeviceById(gatewayId.value!), ticket);
    const profile = await session.wait(getDeviceProfileById(d.deviceProfileId!.id), ticket);
    if (!d.additionalInfo?.gateway || isVideoProfile(profile))
      throw new Error('请选择普通网关设备；摄像头须使用Video API');
  }
  async function read(ticket: number) {
    const [s, v, c, t] = await session.wait(
      Promise.all([
        getAttributesByScope(entity(), Scope.SHARED_SCOPE),
        getAttributesByScope(entity(), Scope.SERVER_SCOPE),
        getAttributesByScope(entity(), Scope.CLIENT_SCOPE),
        getLatestTimeseries(entity(), 'currentVersion,Version'),
      ]),
      ticket,
    );
    shared.value = Object.fromEntries(s.map((v) => [v.key, v.value]));
    server.value = Object.fromEntries(v.map((v) => [v.key, v.value]));
    client.value = Object.fromEntries(c.map((v) => [v.key, v.value]));
    connectorNames(shared.value.active_connectors);
    connectorNames(server.value.inactive_connectors);
    clientVersion.value = String(
      client.value.Version ||
        client.value.currentVersion ||
        latestValues(t).Version ||
        latestValues(t).currentVersion ||
        '',
    );
    state.value =
      server.value.active === undefined
        ? '状态未知'
        : server.value.active &&
            (!server.value.lastDisconnectTime ||
              Number(server.value.lastConnectTime) > Number(server.value.lastDisconnectTime))
          ? '平台连接活跃'
          : '离线';
    const defaults = gatewayGeneralDefaults(location.hostname);
    general.value = Object.fromEntries(
      Object.entries(defaults).map(([k, v]) => [k, cloneDraft(shared.value[k] ?? client.value[k] ?? v)]),
    );
    submittedLegacy.value = shared.value.configuration ? decodeGateway(shared.value.configuration) : {};
    if (!loaded.value)
      protocol.value = shared.value.general_configuration
        ? 'grouped'
        : client.value.current_configuration || shared.value.configuration
          ? 'legacy'
          : 'grouped';
    legacy.value =
      shared.value.configuration || client.value.current_configuration
        ? decodeGateway(shared.value.configuration || client.value.current_configuration)
        : {
            thingsboard: {
              thingsboard: {
                host: location.hostname,
                port: 1883,
                remoteConfiguration: true,
                security: { accessToken: '' },
              },
              connectors: [],
              storage: { type: 'memory', read_records_count: 100, max_records_count: 100000 },
              logs: btoa(''),
            },
          };
    drafts.value = server.value.configuration_drafts ? decodeGateway(server.value.configuration_drafts) : {};
    if (client.value.current_configuration)
      client.value.current_configuration = decodeGateway(client.value.current_configuration);
    legacyLevel.value = String(shared.value.RemoteLoggingLevel || 'INFO');
    templates.value = { entries: cloneDraft(server.value[`${templateType.value}_template`] || []) };
    templateLoaded.value = true;
    loaded.value = true;
  }
  async function execute(action: (ticket: number) => Promise<void>, success: string) {
    if (busy.value || !gatewayId.value) return;
    const ticket = session.current();
    busy.value = true;
    error.value = '';
    notice.value = '';
    try {
      validateObjectDraft(general.value, legacy.value, drafts.value, connector.value, templates.value, rpcParams.value);
      await guard(ticket);
      await action(ticket);
      if (session.active(ticket)) notice.value = success;
    } catch (e) {
      if (session.active(ticket))
        error.value = maskManagementText(
          (e as Error).message || '操作失败，请重新读取确认当前状态',
          managementSecrets(general.value, legacy.value, shared.value, client.value, server.value),
        );
    } finally {
      if (session.active(ticket)) busy.value = false;
    }
  }
  const reload = () => execute(read, '已读取最新状态');
  async function partial(ticket: number, action: () => Promise<any>) {
    try {
      await session.wait(action(), ticket);
    } catch {
      if (session.active(ticket)) {
        try {
          await read(ticket);
        } catch {}
        throw new Error('多步骤操作未全部完成，可能已部分生效；已尝试回读，请核对后再保存。');
      }
    }
  }
  const saveGeneral = () =>
    execute(async (ticket) => {
      if (protocol.value === 'grouped') {
        validateGeneral(general.value);
        const data = cloneDraft(general.value),
          ts = Date.now();
        for (const k of ['general_configuration', 'grpc_configuration', 'storage_configuration', 'logs_configuration'])
          data[k].ts = ts;
        await partial(ticket, async () => {
          await session.wait(saveDeviceAttributes(gatewayId.value!, Scope.SHARED_SCOPE, data), ticket);
          await credentials(ticket, data.general_configuration.security);
        });
      } else {
        if (!legacy.value.thingsboard?.thingsboard || !Array.isArray(legacy.value.thingsboard?.connectors))
          throw new Error('旧协议须保留外层thingsboard部署配置及内部thingsboard/连接器列表');
        await partial(ticket, async () => {
          await session.wait(
            saveDeviceAttributes(gatewayId.value!, Scope.SERVER_SCOPE, {
              configuration_drafts: encodeGateway(drafts.value),
            }),
            ticket,
          );
          await session.wait(
            saveDeviceAttributes(gatewayId.value!, Scope.SHARED_SCOPE, {
              configuration: encodeGateway(legacy.value),
              RemoteLoggingLevel: legacyLevel.value.toUpperCase(),
            }),
            ticket,
          );
        });
      }
      await read(ticket);
    }, '配置已下发；请读取设备回报确认实际应用');
  async function credentials(ticket: number, security: any) {
    const original = await session.wait(getDeviceCredentialsByDeviceId(gatewayId.value!), ticket);
    await session.wait(updateDeviceCredentials(gatewayCredentials(original, security)), ticket);
  }
  const syncCredentials = () =>
    execute(
      (ticket) =>
        credentials(
          ticket,
          protocol.value === 'grouped'
            ? general.value.general_configuration.security
            : { type: 'accessToken', ...legacy.value.thingsboard.thingsboard.security },
        ),
      '平台设备凭证已同步',
    );
  function newConnector() {
    originalName.value = '';
    originalEnabled.value = false;
    connector.value = {
      name: '',
      type: 'mqtt',
      configuration: '',
      configurationJson: connectorDefault('mqtt', clientVersion.value),
      configVersion: clientVersion.value || undefined,
      enableRemoteLogging: false,
      logLevel: 'INFO',
      sendDataOnlyOnChange: false,
      mode: 'basic',
    };
  }
  function editConnector(row: any) {
    if (busy.value) return;
    originalName.value = row.name;
    originalEnabled.value = row.enabled;
    connector.value = cloneDraft(row);
    delete connector.value.enabled;
  }
  function closeConnector() {
    if (!busy.value) connector.value = undefined;
  }
  function resetConnectorDefault() {
    connector.value.configurationJson = connectorDefault(connector.value.type, clientVersion.value);
  }
  async function writeConnector(ticket: number, c: any, enabled: boolean, old: string, wasEnabled: boolean) {
    if (protocol.value === 'legacy') {
      await writeLegacy(ticket, changeLegacyConnector(legacy.value, drafts.value, c, enabled, old));
      return;
    }
    const target = enabled ? Scope.SHARED_SCOPE : Scope.SERVER_SCOPE,
      original = wasEnabled ? Scope.SHARED_SCOPE : Scope.SERVER_SCOPE;
    const active = connectorNames(shared.value.active_connectors).filter((n) => n !== old && n !== c.name),
      inactive = connectorNames(server.value.inactive_connectors).filter((n) => n !== old && n !== c.name);
    (enabled ? active : inactive).push(c.name);
    await partial(ticket, async () => {
      await session.wait(
        saveDeviceAttributes(gatewayId.value!, target, { [c.name]: { ...c, ts: Date.now() } }),
        ticket,
      );
      await session.wait(
        saveDeviceAttributes(gatewayId.value!, Scope.SHARED_SCOPE, { active_connectors: active }),
        ticket,
      );
      await session.wait(
        saveDeviceAttributes(gatewayId.value!, Scope.SERVER_SCOPE, { inactive_connectors: inactive }),
        ticket,
      );
      if (old && (old !== c.name || original !== target))
        await session.wait(deleteDeviceAttributes(gatewayId.value!, original, [old]), ticket);
    });
    await read(ticket);
  }
  async function writeLegacy(ticket: number, next: any) {
    await partial(ticket, async () => {
      await session.wait(
        saveDeviceAttributes(gatewayId.value!, Scope.SERVER_SCOPE, {
          configuration_drafts: encodeGateway(next.drafts),
        }),
        ticket,
      );
      await session.wait(
        saveDeviceAttributes(gatewayId.value!, Scope.SHARED_SCOPE, {
          configuration: encodeGateway(next.legacy),
          RemoteLoggingLevel: legacyLevel.value.toUpperCase(),
        }),
        ticket,
      );
    });
    await read(ticket);
  }
  const saveConnector = () =>
    execute(async (ticket) => {
      const c = cloneDraft(connector.value);
      if (!c.configuration) c.configuration = connectorFilename(c.name);
      validateConnector(
        c,
        connectorRows.value.map((v) => v.name),
        originalName.value,
        connectorRows.value,
      );
      await writeConnector(ticket, c, originalEnabled.value, originalName.value, originalEnabled.value);
      connector.value = undefined;
    }, '连接器已保存；等待设备回报');
  const toggleConnector = (row: any) =>
    execute(async (ticket) => {
      const c = cloneDraft(row);
      delete c.enabled;
      validateConnector(
        c,
        connectorRows.value.map((v) => v.name),
        c.name,
        connectorRows.value,
      );
      await writeConnector(ticket, c, !row.enabled, c.name, row.enabled);
    }, '连接器启停配置已保存');
  const removeConnector = (row: any) =>
    execute(async (ticket) => {
      if (protocol.value === 'legacy') {
        await writeLegacy(ticket, changeLegacyConnector(legacy.value, drafts.value, row, row.enabled, row.name, true));
        return;
      }
      await partial(ticket, async () => {
        await session.wait(
          saveDeviceAttributes(gatewayId.value!, row.enabled ? Scope.SHARED_SCOPE : Scope.SERVER_SCOPE, {
            [row.enabled ? 'active_connectors' : 'inactive_connectors']: connectorNames(
              row.enabled ? shared.value.active_connectors : server.value.inactive_connectors,
            ).filter((n) => n !== row.name),
          }),
          ticket,
        );
        await session.wait(
          deleteDeviceAttributes(gatewayId.value!, row.enabled ? Scope.SHARED_SCOPE : Scope.SERVER_SCOPE, [row.name]),
          ticket,
        );
      });
      await read(ticket);
    }, '连接器已移除');
  const readTemplates = () =>
    execute(async (ticket) => {
      templateLoaded.value = false;
      selectedTemplate.value = undefined;
      const data = await session.wait(
        getAttributesByScope(entity(), Scope.SERVER_SCOPE, { keys: `${templateType.value}_template` }),
        ticket,
      );
      templates.value = { entries: cloneDraft(data[0]?.value || []) };
      templateLoaded.value = true;
    }, '模板已读取');
  function addTemplate() {
    if (!templateLoaded.value || !templateName.value.trim()) {
      error.value = '先读取模板并填写模板名称';
      return;
    }
    templates.value.entries.push({
      name: templateName.value.trim(),
      type: templateType.value,
      config: cloneDraft(rpcParams.value),
    });
  }
  function useTemplate() {
    if (selectedTemplate.value != null) {
      const item = templates.value.entries[selectedTemplate.value];
      rpcParams.value = cloneDraft(item.config);
      notice.value = '已载入RPC参数；请切换RPC页并核对方法/connectorId后确认发送';
    }
  }
  const saveTemplates = () =>
    execute(async (ticket) => {
      if (!templateLoaded.value) throw new Error('请先读取模板');
      if (
        !Array.isArray(templates.value.entries) ||
        templates.value.entries.some((v) => !v.name || v.type !== templateType.value || !v.config)
      )
        throw new Error('模板需name/config/type，类型须与所选类型一致');
      await session.wait(
        saveDeviceAttributes(gatewayId.value!, Scope.SERVER_SCOPE, {
          [`${templateType.value}_template`]: cloneDraft(templates.value.entries),
        }),
        ticket,
      );
    }, '模板已保存');
  const readLogs = () =>
    execute(async (ticket) => {
      const now = Date.now();
      const data = await session.wait(
        getTimeseries({
          entityType: EntityType.DEVICE,
          entityId: gatewayId.value!,
          keys: logKey.value,
          startTs: now - hours.value * 3600000,
          endTs: now,
          agg: 'NONE',
          limit: 2000,
          orderBy: 'DESC',
        }),
        ticket,
      );
      logs.value = samples(data[logKey.value]).map((v) => ({
        time: new Date(v.ts).toLocaleString(),
        value: maskManagementText(
          typeof v.value === 'string' ? v.value : JSON.stringify(v.value),
          managementSecrets(general.value, legacy.value, shared.value, client.value, server.value),
        ),
      }));
    }, '日志已读取（上限2000条）');
  const sendRpc = () =>
    execute(async (ticket) => {
      if (!Number.isInteger(rpcTimeout.value) || rpcTimeout.value < 1000 || rpcTimeout.value > 120000)
        throw new Error('RPC超时须为1000到120000毫秒的整数');
      if (
        !/^gateway_[a-z_]+$/.test(rpcMethod.value) &&
        !connectorTypes.some((t) => rpcMethod.value.startsWith(t + '_'))
      )
        throw new Error('仅允许网关或已支持连接器命令');
      rpcResult.value = JSON.stringify(
        await session.wait(
          rpcSendTwoway(gatewayId.value!, {
            method: rpcMethod.value,
            params: cloneDraft(rpcParams.value),
            timeout: rpcTimeout.value,
          }),
          ticket,
        ),
        null,
        2,
      );
    }, 'RPC已返回；持久请求请按rpcId继续查询');
</script>
