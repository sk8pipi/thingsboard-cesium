<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" />
    <p>统计按服务实例上报；各值为采样周期计数。没有统计记录可能表示无流量或统计未开启。</p>
    <div class="flex gap-2 my-3"
      ><Input v-model:value="search" placeholder="搜索队列/服务" @press-enter="load(1)" /><Button
        :loading="loading"
        @click="load(1)"
        >查询</Button
      ></div
    >
    <Table :data-source="items" :columns="columns" :pagination="false" row-key="id.id" :loading="loading">
      <template #bodyCell="{ column, record }"
        ><Button v-if="column.key === 'actions'" size="small" @click="select(record)">指标与趋势</Button></template
      >
    </Table>
    <Pagination class="my-3" :current="page" :page-size="20" :total="total" :show-size-changer="false" @change="load" />
    <Modal
      :open="!!selected"
      :title="selected?.queueName + ' / ' + selected?.serviceId"
      :width="1100"
      :footer="null"
      @cancel="close"
    >
      <Alert v-if="metricError" :message="metricError" type="error" />
      <Button class="my-3" :loading="metricLoading" @click="loadMetrics">刷新指标</Button>
      <Table
        :data-source="metrics"
        :columns="[
          { title: '指标', dataIndex: 'name' },
          { title: '最近采样值', dataIndex: 'value' },
        ]"
        row-key="name"
        :pagination="false"
      />
      <p v-if="exception" class="my-3 whitespace-pre-wrap">最近异常：{{ exception }}</p>
      <TelemetryTrend
        v-if="selected"
        :entity="{ entityType: EntityType.QUEUE_STATS, id: selected.id.id }"
        :keys="queueMetrics"
      />
    </Modal>
  </div>
</template>
<script setup lang="ts">
  import { ref, onMounted, onBeforeUnmount } from 'vue';
  import { Alert, Button, Input, Table, Pagination, Modal } from 'ant-design-vue';
  import { queueStatistics } from '/@/api/tb/queueStats';
  import { getLatestTimeseries } from '/@/api/tb/telemetry';
  import { latestValues } from '/@/utils/tb/managementTelemetry';
  import { queueMetrics } from '/@/utils/tb/usageMetrics';
  import { EntityType } from '/@/enums/entityTypeEnum';
  import TelemetryTrend from './TelemetryTrend.vue';
  const search = ref(''),
    items = ref<any[]>([]),
    page = ref(1),
    total = ref(0),
    loading = ref(false),
    error = ref(''),
    selected = ref<any>(),
    metrics = ref<any[]>([]),
    metricError = ref(''),
    exception = ref(''),
    metricLoading = ref(false);
  const columns = [
    { title: '队列', dataIndex: 'queueName' },
    { title: '服务实例', dataIndex: 'serviceId' },
    { title: '操作', key: 'actions' },
  ];
  let generation = 0,
    query = 0,
    metricQuery = 0;
  async function load(next = page.value) {
    const current = generation,
      ticket = ++query;
    loading.value = true;
    page.value = next;
    error.value = '';
    try {
      const result = await queueStatistics({
        page: next - 1,
        pageSize: 20,
        textSearch: search.value,
        sortProperty: 'createdTime',
        sortOrder: 'DESC',
      });
      if (current !== generation || ticket !== query) return;
      items.value = result.data;
      total.value = result.totalElements;
    } catch {
      if (current === generation && ticket === query) error.value = '队列统计目录加载失败';
    } finally {
      if (current === generation && ticket === query) loading.value = false;
    }
  }
  function close() {
    metricQuery++;
    selected.value = undefined;
    metrics.value = [];
    exception.value = '';
    metricLoading.value = false;
  }
  function select(record: any) {
    close();
    selected.value = record;
    loadMetrics();
  }
  async function loadMetrics() {
    if (!selected.value) return;
    const current = generation,
      ticket = ++metricQuery;
    metricLoading.value = true;
    metricError.value = '';
    try {
      const values = latestValues(
        await getLatestTimeseries(
          { entityType: EntityType.QUEUE_STATS, id: selected.value.id.id },
          queueMetrics.concat('ruleEngineException').join(','),
          true,
        ),
      );
      if (current !== generation || ticket !== metricQuery) return;
      metrics.value = queueMetrics.map((name) => ({ name, value: values[name] ?? '无数据' }));
      const detail = values.ruleEngineException;
      exception.value = detail ? (typeof detail === 'string' ? detail : JSON.stringify(detail, null, 2)) : '';
    } catch {
      if (current === generation && ticket === metricQuery) {
        metricError.value = '队列指标读取失败';
        metrics.value = [];
        exception.value = '';
      }
    } finally {
      if (current === generation && ticket === metricQuery) metricLoading.value = false;
    }
  }
  onMounted(() => load());
  onBeforeUnmount(() => {
    generation++;
    metricQuery++;
  });
</script>
