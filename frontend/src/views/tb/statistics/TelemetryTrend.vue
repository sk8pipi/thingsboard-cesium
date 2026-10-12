<template>
  <div>
    <Alert v-if="error" :message="error" type="error" />
    <div class="flex gap-2 my-3"
      ><RangePicker v-model:value="range" show-time /><Button :loading="loading" @click="load">查询趋势</Button></div
    >
    <Alert v-if="truncated" type="warning" message="部分序列达到2000条展示上限，请缩小时间范围。" />
    <p v-if="!loading && !hasData">所选时间范围无有效数值数据。</p>
    <div ref="chart" style="height: 360px"></div>
  </div>
</template>
<script setup lang="ts">
  import { ref, watch, onBeforeUnmount, type Ref } from 'vue';
  import dayjs, { type Dayjs } from 'dayjs';
  import { DatePicker, Button, Alert } from 'ant-design-vue';
  import { useECharts } from '/@/hooks/web/useECharts';
  import { getTimeseries } from '/@/api/tb/telemetry';
  import type { EntityType } from '/@/enums/entityTypeEnum';
  import { samples } from '/@/utils/tb/managementTelemetry';
  const props = defineProps<{ entity: EntityId<EntityType>; keys: string[] }>(),
    RangePicker = DatePicker.RangePicker,
    range = ref<[Dayjs, Dayjs]>([dayjs().subtract(1, 'day'), dayjs()]),
    chart = ref<HTMLDivElement>() as Ref<HTMLDivElement>,
    error = ref(''),
    loading = ref(false),
    truncated = ref(false),
    hasData = ref(false);
  const { setOptions } = useECharts(chart);
  let generation = 0,
    query = 0;
  async function load() {
    if (!range.value?.[0] || !range.value?.[1]) {
      error.value = '请选择起止时间';
      return;
    }
    const startTs = range.value[0].valueOf(),
      endTs = range.value[1].valueOf();
    if (endTs <= startTs || endTs - startTs > 31 * 86400000) {
      error.value = '时间范围应大于0且不超过31天';
      return;
    }
    const current = generation,
      ticket = ++query;
    loading.value = true;
    error.value = '';
    hasData.value = false;
    truncated.value = false;
    try {
      const data = await getTimeseries({
        entityType: props.entity.entityType!,
        entityId: props.entity.id,
        keys: props.keys.join(','),
        startTs,
        endTs,
        agg: 'NONE',
        orderBy: 'ASC',
        limit: 2001,
        useStrictDataTypes: true,
      });
      if (current !== generation || ticket !== query) return;
      const series = props.keys.map((key) => {
        const points = samples(data[key]);
        if (points.length > 2000) truncated.value = true;
        return {
          name: key,
          type: 'line' as const,
          showSymbol: false,
          connectNulls: false,
          data: points
            .slice(0, 2000)
            .map((v) => [
              v.ts,
              v.value === null || v.value === '' || !Number.isFinite(Number(v.value)) ? null : Number(v.value),
            ]),
        };
      });
      hasData.value = series.some((s) => s.data.some((v) => v[1] !== null));
      setOptions({
        tooltip: { trigger: 'axis', renderMode: 'richText' },
        legend: { type: 'scroll' },
        grid: { left: 70, right: 30, bottom: 65, top: 60 },
        xAxis: { type: 'time', min: startTs, max: endTs },
        yAxis: { type: 'value' },
        dataZoom: [{ type: 'inside' }, { type: 'slider' }],
        series,
      });
    } catch {
      if (current === generation && ticket === query) {
        error.value = '趋势查询失败';
        setOptions({ series: [] });
      }
    } finally {
      if (current === generation && ticket === query) loading.value = false;
    }
  }
  watch(
    () => [props.entity.id, props.entity.entityType, props.keys.join(',')],
    () => {
      generation++;
      load();
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    generation++;
  });
</script>
