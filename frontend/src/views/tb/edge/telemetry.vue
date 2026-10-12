<template>
  <div>
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <div class="flex gap-2 my-3">
      <Select v-model:value="scope" :disabled="busy" :options="scopes" style="width: 180px" />
      <Input v-model:value="search" placeholder="过滤键名" />
      <Button :loading="loading" @click="load">刷新</Button>
      <Button v-if="admin" :disabled="busy" @click="edit()"
        >新增{{ scope === Scope.SERVER_SCOPE ? '服务器属性' : '遥测' }}</Button
      >
    </div>
    <Table :data-source="filtered" :columns="columns" row-key="key" :loading="loading" :pagination="{ pageSize: 20 }">
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'value'">{{ display(record.value) }}</span>
        <span v-else-if="column.key === 'time'">{{ new Date(record.ts).toLocaleString() }}</span>
        <template v-else-if="column.key === 'actions'">
          <Button v-if="scope === 'LATEST_TELEMETRY'" size="small" @click="history(record.key)">历史与趋势</Button>
          <Button v-if="admin && scope === Scope.SERVER_SCOPE" size="small" :disabled="busy" @click="edit(record)"
            >编辑</Button
          >
          <Popconfirm
            v-if="admin && scope === Scope.SERVER_SCOPE"
            title="删除此服务器属性？"
            @confirm="removeAttribute(record.key)"
          >
            <Button size="small" danger :disabled="busy">删除</Button>
          </Popconfirm>
          <Button
            v-if="admin && scope === 'LATEST_TELEMETRY'"
            size="small"
            danger
            :disabled="busy"
            @click="openDelete(record.key)"
            >删除遥测</Button
          >
        </template>
      </template>
    </Table>
    <Modal
      :open="editorOpen"
      title="属性 / 遥测值"
      :confirm-loading="busy"
      :closable="!busy"
      :keyboard="!busy"
      :mask-closable="false"
      :cancel-button-props="{ disabled: busy }"
      @cancel="closeEditor"
      @ok="save"
    >
      <Alert v-if="formError" :message="formError" type="error" class="mb-3" />
      <Input v-model:value="key" :disabled="busy || editing" placeholder="键名" class="mb-3" />
      <Select v-model:value="valueType" :disabled="busy" :options="valueTypes" style="width: 100%" class="mb-3" />
      <SecretTextArea :value="value" :disabled="busy" @update:value="value = $event" />
      <p>字符串原样保存；其他类型填写 JSON。新增遥测使用服务器接收时间。</p>
    </Modal>
    <Modal :open="historyOpen" title="遥测历史与趋势" :width="1000" :footer="null" @cancel="closeHistory">
      <TelemetryTrend v-if="historyOpen" :entity="entity" :keys="[historyKey]" />
      <div class="flex gap-2 my-3"
        ><RangePicker v-model:value="range" show-time /><Button :loading="historyLoading" @click="loadHistory"
          >查询明细</Button
        ></div
      >
      <Alert v-if="historyError" :message="historyError" type="error" />
      <Alert v-if="truncated" type="warning" message="明细达到2000条上限，请缩小时间范围。" />
      <Table
        :data-source="historyRows"
        :columns="historyColumns"
        :pagination="{ pageSize: 20 }"
        :row-key="(r) => `${r.ts}:${display(r.value)}`"
      >
        <template #bodyCell="{ column, record }"
          ><span v-if="column.key === 'value'">{{ display(record.value) }}</span
          ><span v-else>{{ new Date(record.ts).toLocaleString() }}</span></template
        >
      </Table>
    </Modal>
    <Modal
      :open="deleteOpen"
      title="删除遥测"
      :confirm-loading="busy"
      :closable="!busy"
      :keyboard="!busy"
      :mask-closable="false"
      :cancel-button-props="{ disabled: busy }"
      @cancel="closeDelete"
      @ok="removeTelemetry"
    >
      <Alert type="warning" :message="`将删除 ${deleteKey} 的所选历史数据。请确认范围。`" class="mb-3" />
      <Alert v-if="formError" :message="formError" type="error" />
      <Checkbox v-model:checked="deleteAll" :disabled="busy">删除此键全部数据</Checkbox>
      <RangePicker v-if="!deleteAll" v-model:value="deleteRange" :disabled="busy" show-time class="my-3" />
      <Checkbox v-model:checked="rewriteLatest" :disabled="busy">删除后重算最新值</Checkbox>
    </Modal>
  </div>
</template>
<script setup lang="ts">
  import { ref, computed, watch, onBeforeUnmount } from 'vue';
  import { Alert, Button, Checkbox, DatePicker, Input, Modal, Popconfirm, Select, Table } from 'ant-design-vue';
  import dayjs, { type Dayjs } from 'dayjs';
  import { EntityType } from '/@/enums/entityTypeEnum';
  import { Scope } from '/@/enums/telemetryEnum';
  import {
    getAttributesByScope,
    getLatestTimeseries,
    getTimeseries,
    saveEntityAttributesV1,
    saveEntityTelemetry,
    deleteEntityAttributes,
    deleteEntityTimeseries,
  } from '/@/api/tb/telemetry';
  import { samples } from '/@/utils/tb/managementTelemetry';
  import SecretTextArea from '/@/views/tb/components/SecretTextArea.vue';
  import TelemetryTrend from '/@/views/tb/statistics/TelemetryTrend.vue';
  const props = defineProps<{ id: string; admin: boolean }>(),
    entity = computed(() => ({ entityType: EntityType.EDGE, id: props.id })),
    RangePicker = DatePicker.RangePicker;
  const scope = ref<string>(Scope.SERVER_SCOPE),
    search = ref(''),
    rows = ref<any[]>([]),
    loading = ref(false),
    busy = ref(false),
    error = ref(''),
    formError = ref(''),
    editorOpen = ref(false),
    key = ref(''),
    value = ref(''),
    valueType = ref('STRING'),
    editing = ref(false),
    historyOpen = ref(false),
    historyKey = ref(''),
    historyRows = ref<any[]>([]),
    historyLoading = ref(false),
    historyError = ref(''),
    truncated = ref(false),
    range = ref<[Dayjs, Dayjs]>([dayjs().subtract(1, 'day'), dayjs()]),
    deleteOpen = ref(false),
    deleteKey = ref(''),
    deleteAll = ref(false),
    rewriteLatest = ref(true),
    deleteRange = ref<[Dayjs, Dayjs]>([dayjs().subtract(1, 'day'), dayjs()]);
  const scopes = [
      { value: Scope.SERVER_SCOPE, label: '服务器属性' },
      { value: 'LATEST_TELEMETRY', label: '最新遥测' },
    ],
    valueTypes = ['STRING', 'NUMBER', 'BOOLEAN', 'JSON'].map((v) => ({ value: v, label: v })),
    columns = [
      { title: '键名', dataIndex: 'key' },
      { title: '值', key: 'value' },
      { title: '更新时间', key: 'time' },
      { title: '操作', key: 'actions' },
    ],
    historyColumns = [
      { title: '时间', key: 'time' },
      { title: '值', key: 'value' },
    ];
  const filtered = computed(() => rows.value.filter((r) => r.key.includes(search.value)));
  let generation = 0,
    query = 0,
    historyQuery = 0;
  function display(v: any) {
    return typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
  }
  async function load() {
    const current = generation,
      ticket = ++query,
      selected = scope.value;
    loading.value = true;
    error.value = '';
    try {
      const data =
        selected === Scope.SERVER_SCOPE
          ? await getAttributesByScope(entity.value, Scope.SERVER_SCOPE)
          : await getLatestTimeseries(entity.value);
      if (current !== generation || ticket !== query) return;
      rows.value =
        selected === Scope.SERVER_SCOPE
          ? (data as any[]).map((v) => ({ key: v.key, value: v.value, ts: v.lastUpdateTs }))
          : Object.entries(data).flatMap(([k, v]) => {
              const point = samples(v).sort((a, b) => b.ts - a.ts)[0];
              return point ? [{ key: k, ...point }] : [];
            });
    } catch {
      if (current === generation && ticket === query) {
        rows.value = [];
        error.value = '属性与遥测读取失败';
      }
    } finally {
      if (current === generation && ticket === query) loading.value = false;
    }
  }
  function edit(record?: any) {
    if (busy.value || !props.admin) return;
    editing.value = !!record;
    key.value = record?.key || '';
    valueType.value =
      typeof record?.value === 'number'
        ? 'NUMBER'
        : typeof record?.value === 'boolean'
          ? 'BOOLEAN'
          : record?.value !== null && typeof record?.value === 'object'
            ? 'JSON'
            : 'STRING';
    value.value = record ? display(record.value) : '';
    formError.value = '';
    editorOpen.value = true;
  }
  function closeEditor() {
    if (busy.value) return;
    editorOpen.value = false;
    value.value = '';
    key.value = '';
  }
  async function write(action: () => Promise<any>) {
    if (busy.value || !props.admin) return;
    const current = generation;
    busy.value = true;
    formError.value = '';
    error.value = '';
    try {
      await action();
      if (current !== generation) return;
      editorOpen.value = false;
      deleteOpen.value = false;
      value.value = '';
      await load();
    } catch {
      if (current === generation) {
        formError.value = '操作失败，请检查权限；重试前刷新确认结果';
        error.value = formError.value;
      }
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  async function save() {
    if (busy.value || !props.admin) return;
    try {
      if (!key.value.trim() || ['__proto__', 'constructor', 'prototype'].includes(key.value.trim()))
        throw new Error('请填写有效键名');
      const v = valueType.value === 'STRING' ? value.value : JSON.parse(value.value);
      if (valueType.value === 'NUMBER' && (typeof v !== 'number' || !Number.isFinite(v))) throw new Error('数值无效');
      if (valueType.value === 'BOOLEAN' && typeof v !== 'boolean') throw new Error('布尔值应为 true 或 false');
      const data = { [key.value.trim()]: v },
        target = { ...entity.value };
      await write(() =>
        scope.value === Scope.SERVER_SCOPE
          ? saveEntityAttributesV1(target, Scope.SERVER_SCOPE, data)
          : saveEntityTelemetry(target, data),
      );
    } catch (e) {
      formError.value = e instanceof Error ? e.message : '值格式无效';
    }
  }
  const removeAttribute = (key: string) =>
    write(() => deleteEntityAttributes({ ...entity.value }, Scope.SERVER_SCOPE, [key]));
  function validRange(v: [Dayjs, Dayjs] | undefined) {
    if (!v?.[0] || !v?.[1] || v[1].valueOf() <= v[0].valueOf()) throw new Error('请选择有效起止时间');
    return { startTs: v[0].valueOf(), endTs: v[1].valueOf() };
  }
  function history(key: string) {
    historyQuery++;
    historyKey.value = key;
    historyOpen.value = true;
    historyRows.value = [];
    loadHistory();
  }
  function closeHistory() {
    historyQuery++;
    historyOpen.value = false;
    historyLoading.value = false;
    historyError.value = '';
    historyRows.value = [];
    historyKey.value = '';
  }
  async function loadHistory() {
    const current = generation,
      ticket = ++historyQuery;
    historyError.value = '';
    truncated.value = false;
    try {
      const interval = validRange(range.value);
      if (interval.endTs - interval.startTs > 31 * 86400000) throw new Error('单次查询不超过31天');
      historyLoading.value = true;
      const data = await getTimeseries({
        entityType: EntityType.EDGE,
        entityId: props.id,
        keys: historyKey.value,
        ...interval,
        limit: 2001,
        agg: 'NONE',
        orderBy: 'ASC',
        useStrictDataTypes: true,
      });
      if (current !== generation || ticket !== historyQuery || !historyOpen.value) return;
      const list = samples(data[historyKey.value]);
      truncated.value = list.length > 2000;
      historyRows.value = list.slice(0, 2000);
    } catch (e) {
      if (current === generation && ticket === historyQuery) {
        historyRows.value = [];
        historyError.value = e instanceof Error && /时间|31天/.test(e.message) ? e.message : '历史遥测查询失败';
      }
    } finally {
      if (current === generation && ticket === historyQuery) historyLoading.value = false;
    }
  }
  function openDelete(key: string) {
    if (busy.value || !props.admin) return;
    deleteKey.value = key;
    deleteAll.value = false;
    rewriteLatest.value = true;
    formError.value = '';
    deleteOpen.value = true;
  }
  function closeDelete() {
    if (!busy.value) deleteOpen.value = false;
  }
  async function removeTelemetry() {
    if (busy.value || !props.admin) return;
    try {
      const interval = deleteAll.value ? {} : validRange(deleteRange.value);
      const data = {
        entityType: EntityType.EDGE,
        entityId: props.id,
        keys: deleteKey.value,
        deleteAllDataForKeys: deleteAll.value,
        rewriteLatestIfDeleted: rewriteLatest.value,
        ...interval,
      };
      await write(() => deleteEntityTimeseries(data));
    } catch {
      formError.value = '请选择有效删除时间范围';
    }
  }
  watch(
    () => [props.id, scope.value],
    () => {
      generation++;
      busy.value = false;
      closeEditor();
      closeDelete();
      closeHistory();
      rows.value = [];
      load();
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    generation++;
    historyQuery++;
    rows.value = [];
    historyRows.value = [];
    value.value = '';
  });
</script>
