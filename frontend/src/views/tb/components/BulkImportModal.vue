<template>
  <Modal
    :open="open"
    :title="kind === 'device' ? '批量导入设备' : kind === 'edge' ? '批量导入 Edge' : '批量导入资产'"
    :width="900"
    :mask-closable="false"
    :closable="!busy"
    :keyboard="!busy"
    @cancel="close"
  >
    <template #footer>
      <Button :disabled="busy" @click="close">关闭</Button>
      <Button v-if="!result" type="primary" :loading="busy" :disabled="!rows.length" @click="submit"
        >确认导入 {{ dataRows.length }} 行</Button
      >
    </template>
    <Alert v-if="error" type="error" :message="error" class="mb-3" />
    <template v-if="!result">
      <p v-if="kind === 'edge'"
        >TYPE 为 Edge 类型；NAME、TYPE、ROUTING_KEY、SECRET 必须各映射一次。后端需已有 Edge 根规则链模板。</p
      >
      <p v-else>CSV 的 TYPE 对应设备或资产配置名称。上传后请检查映射，再确认导入。</p>
      <input type="file" accept=".csv,text/csv" :disabled="busy" @change="readFile" />
      <div class="flex gap-4 my-3">
        <Select v-model:value="delimiter" :disabled="busy" :options="delimiters" style="width: 150px" />
        <Checkbox v-model:checked="header" :disabled="busy">首行是标题</Checkbox>
        <Checkbox v-model:checked="update" :disabled="busy">更新已存在的同名实体</Checkbox>
      </div>
      <Alert v-if="update" type="warning" message="同名实体的映射字段、属性或凭证可能被覆盖。请确认 CSV 内容。" />
      <div v-for="(column, index) in columns" :key="index" class="flex gap-3 my-2 items-center">
        <span style="width: 180px">{{ header ? rows[0]?.[index] : `第 ${index + 1} 列` }}</span>
        <Select v-model:value="column.type" :disabled="busy" :options="options" style="width: 300px" />
        <Input
          v-if="isKvColumn(column.type)"
          v-model:value="column.key"
          :disabled="busy"
          placeholder="属性 / 遥测键名"
        />
        <span v-else>{{ isCredentialColumn(column.type) ? '凭证预览已隐藏' : dataRows[0]?.[index] }}</span>
      </div>
      <p v-if="rows.length">共 {{ dataRows.length }} 行。普通字段显示首行样例，凭证内容不会保存到浏览器缓存。</p>
    </template>
    <template v-else>
      <Alert
        :type="result.errors ? 'warning' : 'success'"
        :message="`新建 ${result.created}，更新 ${result.updated}，失败 ${result.errors}`"
      />
      <p v-for="(item, i) in result.errorsList" :key="i" class="my-2">{{ item }}</p>
      <p>导入已经执行；重新打开并上传文件才会再次导入。</p>
    </template>
  </Modal>
</template>
<script setup lang="ts">
  import { computed, ref, watch, onBeforeUnmount } from 'vue';
  import { Alert, Button, Checkbox, Input, Modal, Select } from 'ant-design-vue';
  import { bulkImport, type BulkImportResult, type ImportColumn, type ImportEntityKind } from '/@/api/tb/bulkImport';
  import {
    importColumnsFor,
    isCredentialColumn,
    isKvColumn,
    parseImportCsv,
    redactImportError,
    validateImport,
  } from '/@/utils/tb/bulkImport';
  const props = defineProps<{ open: boolean; kind: ImportEntityKind }>();
  const emit = defineEmits(['update:open', 'success']);
  const file = ref('');
  const delimiter = ref(',');
  const header = ref(true);
  const update = ref(false);
  const rows = ref<string[][]>([]);
  const columns = ref<ImportColumn[]>([]);
  const busy = ref(false);
  const error = ref('');
  const result = ref<BulkImportResult>();
  let epoch = 0;
  const delimiters = [
    { value: ',', label: '逗号' },
    { value: ';', label: '分号' },
    { value: '|', label: '竖线' },
    { value: '\t', label: 'Tab' },
  ];
  const options = computed(() => importColumnsFor(props.kind).map((value) => ({ value, label: value })));
  const dataRows = computed(() => (header.value ? rows.value.slice(1) : rows.value));
  function parse() {
    error.value = '';
    rows.value = [];
    columns.value = [];
    if (!file.value) return;
    try {
      rows.value = parseImportCsv(file.value, delimiter.value);
      columns.value = rows.value[0].map((name) => ({
        type:
          header.value && options.value.some((o) => o.value === name.toUpperCase())
            ? name.toUpperCase()
            : 'SERVER_ATTRIBUTE',
        key: header.value ? name : '',
      }));
    } catch (e) {
      error.value = (e as Error).message;
    }
  }
  watch([delimiter, header], parse);
  watch(
    () => [props.open, props.kind],
    () => {
      epoch++;
      file.value = '';
      rows.value = [];
      columns.value = [];
      error.value = '';
      result.value = undefined;
      busy.value = false;
    },
  );
  async function readFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const selected = input.files?.[0];
    const current = ++epoch;
    if (!selected) return;
    if (selected.size > 10 * 1024 * 1024) {
      error.value = 'CSV 文件不能超过 10 MB';
      input.value = '';
      return;
    }
    const content = await selected.text();
    input.value = '';
    if (current !== epoch || !props.open) return;
    file.value = content;
    parse();
  }
  function close() {
    if (!busy.value) emit('update:open', false);
  }
  async function submit() {
    if (busy.value || result.value) return;
    error.value = '';
    try {
      validateImport(columns.value, dataRows.value, props.kind);
    } catch (e) {
      error.value = (e as Error).message;
      return;
    }
    busy.value = true;
    const current = epoch;
    try {
      const saved = await bulkImport(props.kind, {
        file: file.value,
        mapping: {
          delimiter: delimiter.value,
          header: header.value,
          update: update.value,
          columns: columns.value.map((c) => ({ type: c.type, ...(isKvColumn(c.type) ? { key: c.key?.trim() } : {}) })),
        },
      });
      if (current !== epoch || !props.open) return;
      result.value = {
        ...saved,
        errorsList: (saved.errorsList || []).map((e) => redactImportError(e, dataRows.value, columns.value)),
      };
      file.value = '';
      rows.value = [];
      columns.value = [];
      emit('success');
    } catch {
      if (current === epoch) error.value = '导入请求失败，请检查服务器状态和权限；重试前先确认列表，避免重复导入。';
    } finally {
      if (current === epoch) busy.value = false;
    }
  }
  onBeforeUnmount(() => {
    epoch++;
    file.value = '';
    rows.value = [];
    columns.value = [];
  });
</script>
