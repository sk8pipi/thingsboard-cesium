<template>
  <Alert v-if="error" :message="error" type="error" />
  <div class="flex gap-2 my-3">
    <RangePicker v-model:value="range" show-time /><Input
      v-model:value="search"
      placeholder="搜索事件"
      @press-enter="load(1)"
    />
    <Button :loading="loading" @click="load(1)">查询</Button>
  </div>
  <Table :data-source="items" :columns="columns" :pagination="false" row-key="id.id" :loading="loading">
    <template #bodyCell="{ column, record }">
      <span v-if="column.key === 'status'">{{
        cursor == null ? '未知' : record.createdTime <= cursor ? '已部署' : '待部署'
      }}</span>
      <span v-else-if="column.key === 'time'">{{ new Date(record.createdTime).toLocaleString() }}</span>
      <Button
        v-else-if="column.key === 'content'"
        size="small"
        :disabled="!edgeEventHasContent(record) || detailLoading"
        @click="showContent(record)"
        >详情</Button
      >
    </template>
  </Table>
  <Pagination :current="page" :page-size="20" :total="total" :show-size-changer="false" class="my-3" @change="load" />
  <Modal :open="detailOpen" title="下行事件详情" :width="900" :footer="null" @cancel="closeDetail">
    <Alert v-if="detailError" :message="detailError" type="error" />
    <p>{{ detailSource }}</p
    ><p v-if="detailLoading">加载中…</p>
    <pre style="white-space: pre-wrap; overflow-wrap: anywhere; max-height: 65vh; overflow: auto">{{
      detailContent
    }}</pre>
  </Modal>
</template>
<script setup lang="ts">
  import { ref, watch, onBeforeUnmount } from 'vue';
  import dayjs, { type Dayjs } from 'dayjs';
  import { Alert, Button, Input, Table, Pagination, DatePicker, Modal } from 'ant-design-vue';
  import { edgeEventHasContent, readEdgeEventContent } from './eventContent';
  import { edgeEvents } from '/@/api/tb/edge';
  import { getAttributesByScope } from '/@/api/tb/telemetry';
  import { EntityType } from '/@/enums/entityTypeEnum';
  import { Scope } from '/@/enums/telemetryEnum';
  const RangePicker = DatePicker.RangePicker,
    props = defineProps<{ id: string }>(),
    range = ref<[Dayjs, Dayjs]>([dayjs().subtract(1, 'day'), dayjs()]),
    search = ref(''),
    items = ref<any[]>([]),
    page = ref(1),
    total = ref(0),
    cursor = ref<number>(),
    loading = ref(false),
    error = ref(''),
    detailOpen = ref(false),
    detailLoading = ref(false),
    detailError = ref(''),
    detailSource = ref(''),
    detailContent = ref('');
  const columns = [
    { title: '时间', key: 'time' },
    { title: '类型', dataIndex: 'type' },
    { title: '动作', dataIndex: 'action' },
    { title: '实体 UUID', dataIndex: 'entityId' },
    { title: '下行状态', key: 'status' },
    { title: '正文', key: 'content' },
  ];
  let generation = 0,
    query = 0,
    detailQuery = 0;
  function closeDetail() {
    detailQuery++;
    detailOpen.value = false;
    detailLoading.value = false;
    detailContent.value = '';
    detailSource.value = '';
    detailError.value = '';
  }
  async function showContent(event: any) {
    if (!edgeEventHasContent(event) || detailLoading.value) return;
    const current = generation,
      ticket = ++detailQuery;
    detailOpen.value = true;
    detailLoading.value = true;
    detailError.value = '';
    detailContent.value = '';
    detailSource.value = '';
    try {
      const result = await readEdgeEventContent(event);
      if (current !== generation || ticket !== detailQuery) return;
      detailSource.value = result.source;
      detailContent.value = JSON.stringify(result.content ?? null, null, 2);
    } catch {
      if (current === generation && ticket === detailQuery)
        detailError.value = '事件详情读取失败，实体可能已删除或无权访问';
    } finally {
      if (current === generation && ticket === detailQuery) detailLoading.value = false;
    }
  }
  async function load(next = page.value) {
    if (!range.value?.[0] || !range.value?.[1]) {
      error.value = '请选择起止时间';
      return;
    }
    const current = generation,
      ticket = ++query;
    loading.value = true;
    page.value = next;
    error.value = '';
    try {
      const [result, attrs] = await Promise.all([
        edgeEvents(props.id, {
          page: next - 1,
          pageSize: 20,
          textSearch: search.value,
          sortProperty: 'createdTime',
          sortOrder: 'DESC',
          startTime: range.value[0].valueOf(),
          endTime: range.value[1].valueOf(),
        }),
        getAttributesByScope({ entityType: EntityType.EDGE, id: props.id }, Scope.SERVER_SCOPE, {
          keys: 'queueStartTs',
        }),
      ]);
      if (current !== generation || ticket !== query) return;
      items.value = result.data.map((v) => (edgeEventHasContent(v) ? v : { ...v, body: undefined }));
      total.value = result.totalElements;
      const value = attrs.find((a) => a.key === 'queueStartTs')?.value;
      cursor.value = value != null && Number.isFinite(Number(value)) ? Number(value) : undefined;
    } catch {
      if (current === generation && ticket === query) error.value = '下行事件查询失败';
    } finally {
      if (current === generation && ticket === query) loading.value = false;
    }
  }
  watch(
    () => props.id,
    () => {
      generation++;
      closeDetail();
      items.value = [];
      cursor.value = undefined;
      load(1);
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    generation++;
    closeDetail();
    items.value = [];
  });
</script>
