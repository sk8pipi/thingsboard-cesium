<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <h2>{{ edge?.name || 'Edge 实例' }}</h2>
    <p
      >连接：{{ connectionState(state) }}；版本：{{ state.edgeVersion || '未知' }}；根链：{{
        edge?.rootRuleChainId?.id || '未设置'
      }}</p
    >
    <p v-if="missing">相关规则链检查：{{ missing }}</p>
    <div class="flex gap-2 my-3">
      <Button :loading="loading" @click="load">刷新状态</Button>
      <template v-if="admin">
        <Popconfirm title="启动此 Edge 的完整同步？响应成功后仍需核对下行事件及实际 Edge 状态。" @confirm="synchronize"
          ><Button :disabled="busy">同步</Button></Popconfirm
        >
        <Button
          :disabled="busy"
          @click="
            customerOpen = true;
            customer = undefined;
          "
          >客户归属</Button
        >
        <Button :disabled="busy" @click="showInstructions">安装与升级</Button>
      </template>
    </div>
    <Alert v-if="notice" :message="notice" type="info" />
    <Tabs :destroy-inactive-tab-pane="true">
      <Tabs.TabPane key="resources" tab="已分配资源"
        ><Resources :id="id" :admin="admin" @updated="load"
      /></Tabs.TabPane>
      <Tabs.TabPane v-if="admin" key="events" tab="下行事件"><EdgeEvents :id="id" /></Tabs.TabPane>
      <Tabs.TabPane key="telemetry" tab="属性与遥测"><EdgeTelemetry :key="id" :id="id" :admin="admin" /></Tabs.TabPane>
      <Tabs.TabPane key="alarm" tab="告警"
        ><Alarm :key="id" :entity-type="EntityType.EDGE" :entity-id="id"
      /></Tabs.TabPane>
      <Tabs.TabPane key="event" tab="事件"
        ><Event :key="id" :entity-type="EntityType.EDGE" :entity-id="id"
      /></Tabs.TabPane>
      <Tabs.TabPane key="relation" tab="关系"
        ><Relation :key="id" :entity-type="EntityType.EDGE" :entity-id="id"
      /></Tabs.TabPane>
      <Tabs.TabPane v-if="admin" key="audit" tab="审计日志"
        ><AuditLog :key="id" :entity-type="EntityType.EDGE" :entity-id="id"
      /></Tabs.TabPane>
    </Tabs>
    <Modal
      :open="customerOpen"
      title="客户归属"
      :confirm-loading="busy"
      :closable="!busy"
      :keyboard="!busy"
      :cancel-button-props="{ disabled: busy }"
      :mask-closable="false"
      @ok="setCustomer"
      @cancel="closeCustomer"
    >
      <Select
        v-model:value="customer"
        :disabled="busy"
        :options="customers"
        show-search
        :filter-option="false"
        allow-clear
        style="width: 100%"
        @search="searchCustomers"
        placeholder="搜索客户（留空为解除）"
      />
      <Popconfirm title="允许此 Edge 被公开客户读取？" @confirm="publicize"
        ><Button class="my-3" :disabled="busy">设为公开</Button></Popconfirm
      >
    </Modal>
    <Modal :open="instructionsOpen" title="安装与升级指令" :footer="null" :width="900" @cancel="closeInstructions">
      <p>指令含连接密钥，请妥善保管。这里只展示后端指令，执行会改变实际 Edge 环境。</p>
      <Select
        v-model:value="method"
        :options="['docker', 'ubuntu', 'centos'].map((v) => ({ value: v, label: v }))"
        style="width: 160px"
      />
      <Button :loading="instructionLoading" class="mx-2" @click="getInstructions(false)">安装指令</Button>
      <Button
        :disabled="!upgradeAvailable || !state.edgeVersion"
        :loading="instructionLoading"
        @click="getInstructions(true)"
        >升级指令</Button
      >
      <Alert v-if="instructionError" :message="instructionError" type="error" class="my-3" />
      <SecretTextArea :value="instructions" :disabled="true" class="my-3" />
    </Modal>
  </div>
</template>
<script setup lang="ts">
  import { ref, computed, watch, onBeforeUnmount } from 'vue';
  import { useRoute } from 'vue-router';
  import { Alert, Button, Tabs, Modal, Select, Popconfirm } from 'ant-design-vue';
  import {
    getEdge,
    syncEdge,
    missingEdgeChains,
    assignEdgeCustomer,
    makeEdgePublic,
    edgeInstructions,
    edgeUpgradeAvailable,
  } from '/@/api/tb/edge';
  import { getAttributesByScope, getLatestTimeseries } from '/@/api/tb/telemetry';
  import { customerList } from '/@/api/tb/customer';
  import { EntityType } from '/@/enums/entityTypeEnum';
  import { Scope } from '/@/enums/telemetryEnum';
  import { connectionState, mergeState } from '/@/utils/tb/managementTelemetry';
  import { usePermission } from '/@/hooks/web/usePermission';
  import { Authority } from '/@/enums/authorityEnum';
  import SecretTextArea from '/@/views/tb/components/SecretTextArea.vue';
  import Resources from './resources.vue';
  import EdgeEvents from './events.vue';
  import EdgeTelemetry from './telemetry.vue';
  import Alarm from '/@/views/tb/alarm/list.vue';
  import Event from '/@/views/tb/event/index.vue';
  import Relation from '/@/views/tb/relation/list.vue';
  import AuditLog from '/@/views/tb/auditLog/list.vue';
  const route = useRoute(),
    id = computed(() => String(route.params.edgeId)),
    { hasPermission } = usePermission(),
    admin = hasPermission(Authority.TENANT_ADMIN);
  const edge = ref<any>(),
    state = ref<any>({}),
    missing = ref(''),
    error = ref(''),
    notice = ref(''),
    loading = ref(false),
    busy = ref(false),
    customerOpen = ref(false),
    customer = ref<string>(),
    customers = ref<any[]>([]),
    instructionsOpen = ref(false),
    method = ref('docker'),
    instructions = ref(''),
    instructionLoading = ref(false),
    instructionError = ref(''),
    upgradeAvailable = ref(false);
  let generation = 0,
    query = 0,
    customerQuery = 0,
    instructionQuery = 0;
  async function load() {
    const current = generation,
      ticket = ++query;
    loading.value = true;
    error.value = '';
    const entity = { entityType: EntityType.EDGE, id: id.value };
    const results = await Promise.allSettled([
      getEdge(id.value),
      getAttributesByScope(entity, Scope.SERVER_SCOPE),
      getLatestTimeseries(entity, 'active,lastConnectTime,lastDisconnectTime'),
      ...(admin ? [missingEdgeChains(id.value)] : []),
    ]);
    if (current !== generation || ticket !== query) return;
    loading.value = false;
    if (results[0].status === 'fulfilled') {
      edge.value = results[0].value;
      delete edge.value.secret;
    }
    if (results[1].status === 'fulfilled' && results[2].status === 'fulfilled')
      state.value = mergeState(results[1].value as any[], results[2].value);
    else state.value = {};
    if (results[3]?.status === 'fulfilled') missing.value = String(results[3].value || '');
    if (results.some((r) => r.status === 'rejected')) error.value = '部分信息加载失败，请刷新；缺失状态显示未知';
  }
  async function perform(action: () => Promise<any>, message: string) {
    if (busy.value || !admin) return;
    const current = generation;
    busy.value = true;
    error.value = '';
    try {
      await action();
      if (current === generation) {
        notice.value = message;
        customerOpen.value = false;
        await load();
      }
    } catch {
      if (current === generation) error.value = '操作失败，请检查权限和后端状态';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  const synchronize = () => perform(() => syncEdge(id.value), '同步已请求，请检查下行事件和实际 Edge 状态');
  const setCustomer = () => perform(() => assignEdgeCustomer(id.value, customer.value), '客户归属已更新');
  const publicize = () => perform(() => makeEdgePublic(id.value), 'Edge 已设为公开');
  function closeCustomer() {
    if (busy.value) return;
    customerQuery++;
    customerOpen.value = false;
    customer.value = undefined;
  }
  async function searchCustomers(textSearch = '') {
    const current = generation,
      ticket = ++customerQuery;
    try {
      const result = await customerList({ page: 0, pageSize: 50, textSearch });
      if (current === generation && ticket === customerQuery)
        customers.value = result.data.map((c) => ({ value: c.id.id, label: c.title }));
    } catch {
      if (current === generation) error.value = '客户目录加载失败';
    }
  }
  async function showInstructions() {
    instructionsOpen.value = true;
    instructions.value = '';
    instructionError.value = '';
    upgradeAvailable.value = false;
    const current = generation,
      ticket = ++instructionQuery;
    try {
      const result = await edgeUpgradeAvailable(id.value);
      if (current === generation && ticket === instructionQuery) upgradeAvailable.value = result;
    } catch {
      if (current === generation && ticket === instructionQuery) instructionError.value = '升级能力查询失败';
    }
  }
  function closeInstructions() {
    instructionQuery++;
    instructionsOpen.value = false;
    instructions.value = '';
    instructionLoading.value = false;
  }
  async function getInstructions(upgrade: boolean) {
    if (!admin || instructionLoading.value) return;
    const current = generation,
      ticket = ++instructionQuery;
    instructionLoading.value = true;
    instructions.value = '';
    try {
      const result = await edgeInstructions(
        upgrade ? String(state.value.edgeVersion) : id.value,
        method.value,
        upgrade,
      );
      if (current === generation && ticket === instructionQuery) instructions.value = result.instructions;
    } catch {
      if (current === generation && ticket === instructionQuery) instructionError.value = '指令加载失败';
    } finally {
      if (current === generation && ticket === instructionQuery) instructionLoading.value = false;
    }
  }
  watch(
    id,
    () => {
      generation++;
      edge.value = undefined;
      state.value = {};
      missing.value = '';
      busy.value = false;
      customerQuery++;
      customerOpen.value = false;
      customer.value = undefined;
      customers.value = [];
      notice.value = '';
      error.value = '';
      closeInstructions();
      load();
      if (admin) searchCustomers();
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    generation++;
    instructions.value = '';
    edge.value = undefined;
  });
</script>
