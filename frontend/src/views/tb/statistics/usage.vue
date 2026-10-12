<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <Button :loading="loading" @click="load">刷新用量</Button>
    <h3 class="my-3">实体用量与配额</h3>
    <Table :data-source="entities" :columns="entityColumns" row-key="name" :pagination="false" />
    <h3 class="my-3">本月 API 用量与限额</h3>
    <Table :data-source="metrics" :columns="metricColumns" row-key="name" :pagination="false" />
    <TelemetryTrend v-if="usageEntity" :entity="usageEntity" :keys="apiMetrics.map((m) => m[1] + 'Hourly')" />
    <Alert v-else-if="!loading" class="my-3" message="没有可读取的 API 用量状态实体，无法查询趋势。" type="info" />
  </div>
</template>
<script setup lang="ts">
  import { ref, onMounted, onBeforeUnmount } from 'vue';
  import { Alert, Button, Table } from 'ant-design-vue';
  import { getUsage } from '/@/api/tb/usage';
  import { findEntityDataByQuery } from '/@/api/tb/entityQuery';
  import { getLatestTimeseries } from '/@/api/tb/telemetry';
  import { EntityType } from '/@/enums/entityTypeEnum';
  import { latestValues } from '/@/utils/tb/managementTelemetry';
  import { apiMetrics, quotaLabel } from '/@/utils/tb/usageMetrics';
  import TelemetryTrend from './TelemetryTrend.vue';
  const loading = ref(false),
    error = ref(''),
    entities = ref<any[]>([]),
    metrics = ref<any[]>([]),
    usageEntity = ref<EntityId<EntityType>>();
  const entityColumns = [
      { title: '实体', dataIndex: 'name' },
      { title: '已使用', dataIndex: 'count' },
      { title: '配额', dataIndex: 'limit' },
    ],
    metricColumns = [
      { title: '指标', dataIndex: 'name' },
      { title: '次数', dataIndex: 'count' },
      { title: '限额', dataIndex: 'limit' },
      { title: '状态', dataIndex: 'state' },
    ];
  let generation = 0,
    query = 0;
  async function load() {
    const current = generation,
      ticket = ++query;
    loading.value = true;
    error.value = '';
    const result = await Promise.allSettled([
      getUsage(),
      findEntityDataByQuery({
        entityFilter: { type: 'apiUsageState' },
        pageLink: { page: 0, pageSize: 1 },
        entityFields: [{ type: 'ENTITY_FIELD', key: 'name' }],
      }),
    ]);
    if (current !== generation || ticket !== query) return;
    if (result[0].status === 'fulfilled') {
      const data = result[0].value;
      entities.value = ['devices', 'assets', 'alarms', 'users', 'customers', 'dashboards', 'edges'].map((key) => ({
        name: key,
        count: data[key] ?? '未知',
        limit: quotaLabel(data['max' + key[0].toUpperCase() + key.slice(1)]),
      }));
    } else {
      entities.value = [];
      error.value = '实体用量加载失败';
    }
    if (result[1].status === 'fulfilled') usageEntity.value = result[1].value.data[0]?.entityId;
    else {
      usageEntity.value = undefined;
      error.value = 'API 用量状态查询失败';
    }
    metrics.value = [];
    if (usageEntity.value) {
      try {
        const values = latestValues(
          await getLatestTimeseries(
            usageEntity.value,
            apiMetrics
              .flatMap((m) => m.slice(1))
              .concat('notificationApiState')
              .join(','),
            true,
          ),
        );
        if (current !== generation || ticket !== query) return;
        metrics.value = apiMetrics.map(([name, count, limit, state]) => ({
          name,
          count: values[count] ?? '未知',
          limit: quotaLabel(values[limit]),
          state: values[state] ?? (state === 'smsApiState' ? values.notificationApiState : undefined) ?? '未知',
        }));
      } catch {
        if (current === generation && ticket === query) error.value = 'API 用量遥测加载失败';
      }
    }
    if (current === generation && ticket === query) loading.value = false;
  }
  onMounted(load);
  onBeforeUnmount(() => {
    generation++;
  });
</script>
