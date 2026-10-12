<template>
  <div class="border p-3">
    <h3>脚本测试（独立测试值，不修改真实默认值）</h3>
    <SchemaFields :value="values" :schema="testSchema" :disabled="busy" />
    <Button :loading="busy" @click="test">测试脚本</Button>
    <Alert v-if="error" :message="error" type="error" class="mt-3" />
    <pre v-if="output" class="mt-3 whitespace-pre-wrap">{{ output }}</pre>
  </div>
</template>
<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue';
  import { Alert, Button } from 'ant-design-vue';
  import SchemaFields from '../components/SchemaFields.vue';
  import { testScript } from '/@/api/tb/calculatedField';
  import { scriptTestArguments } from '/@/utils/tb/scriptTest';
  import type { Schema } from '/@/utils/tb/schema';
  const props = defineProps<{ configuration: any; expression?: string }>();
  const values = ref<Record<string, any>>({});
  const busy = ref(false);
  const output = ref('');
  const error = ref('');
  let epoch = 0;
  watch(
    () => props.configuration.arguments,
    (args) => {
      epoch++;
      const now = Date.now();
      values.value = Object.fromEntries(
        Object.entries(args || {}).map(([name, arg]: [string, any]) => [
          name,
          arg.refEntityKey?.type === 'TS_ROLLING'
            ? { type: 'TS_ROLLING', startTs: now - (arg.timeWindow || 900000), endTs: now, values: [] }
            : { type: 'SINGLE_VALUE', value: arg.defaultValue || '', valueType: 'VALUE' },
        ]),
      );
      output.value = '';
      error.value = '';
    },
    { deep: true, immediate: true },
  );
  const testSchema = computed<Schema>(() => {
    const result: Schema = {};
    for (const [name, value] of Object.entries(values.value)) {
      let fields: Schema;
      if (value.type === 'TS_ROLLING')
        fields = {
          startTs: { label: '窗口开始时间戳（毫秒）', kind: 'number', required: true },
          endTs: { label: '窗口结束时间戳（毫秒）', kind: 'number', required: true },
          values: {
            label: '采样',
            kind: 'list',
            required: true,
            item: {
              label: '采样',
              kind: 'object',
              default: { ts: Date.now(), value: 0 },
              fields: { ts: { label: '时间戳（毫秒）', kind: 'number' }, value: { label: '值', kind: 'scalar' } },
            },
          },
        };
      else
        fields = {
          valueType: { label: '输入形式', options: ['VALUE', 'JSON'] },
          value: { label: '测试值', kind: value.valueType === 'JSON' ? 'text' : 'scalar' },
        };
      result[name] = { label: name, kind: 'object', required: true, fields };
    }
    return result;
  });
  onBeforeUnmount(() => {
    epoch++;
    values.value = {};
  });
  watch(
    () => props.expression ?? props.configuration.expression,
    () => {
      epoch++;
      output.value = '';
      error.value = '';
    },
  );
  async function test() {
    if (busy.value) return;
    busy.value = true;
    error.value = '';
    output.value = '';
    const current = epoch;
    try {
      const response = await testScript({
        expression: props.expression ?? props.configuration.expression,
        arguments: scriptTestArguments(values.value),
      });
      if (current === epoch) {
        if (response.error) error.value = String(response.error);
        else
          output.value =
            typeof response.output === 'string' ? response.output : JSON.stringify(response.output, null, 2);
      }
    } catch (e) {
      if (current === epoch) error.value = e instanceof Error && !('config' in e) ? e.message : '脚本测试请求失败';
    } finally {
      busy.value = false;
    }
  }
</script>
