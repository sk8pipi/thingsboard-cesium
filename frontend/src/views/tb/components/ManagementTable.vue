<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <div class="flex gap-2 mb-3">
      <Button v-if="!readOnly" type="primary" :disabled="busy" @click="edit()">新建{{ title }}</Button>
      <Input v-model:value="search" placeholder="搜索名称" @press-enter="load(1)" />
      <Button :loading="loading" @click="load(1)">查询</Button>
      <slot name="toolbar" :reload="load"></slot>
    </div>
    <Table :columns="columns" :data-source="items" :loading="loading" :pagination="false" row-key="id.id">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'actions'">
          <Button size="small" :disabled="busy" @click="edit(record.id.id)">{{ readOnly ? '查看' : '编辑' }}</Button>
          <slot name="actions" :record="record" :reload="load"></slot>
          <Popconfirm
            v-if="!readOnly"
            :title="`确认删除${title}？引用此配置的功能可能无法继续使用。`"
            @confirm="remove(record.id.id)"
          >
            <Button size="small" danger :disabled="busy">删除</Button>
          </Popconfirm>
        </template>
        <slot v-else name="cell" :column="column" :record="record"
          ><span>{{ cell(record, column.dataIndex) }}</span></slot
        >
      </template>
    </Table>
    <Pagination :current="page" :page-size="20" :total="total" :show-size-changer="false" class="my-3" @change="load" />
    <Modal
      :open="open"
      :title="title"
      :width="900"
      :confirm-loading="busy"
      :closable="!busy"
      :keyboard="!busy"
      :mask-closable="false"
      :footer="readOnly ? null : undefined"
      @ok="save"
      @cancel="cancel"
    >
      <Alert v-if="formError" :message="formError" type="error" class="mb-3" />
      <slot v-if="draft" name="form" :value="draft" :busy="busy || readOnly">
        <SchemaFields :value="draft" :schema="schemaFor(draft)" :disabled="busy || readOnly" />
      </slot>
    </Modal>
  </div>
</template>
<script setup lang="ts">
  import { ref, onMounted, onBeforeUnmount } from 'vue';
  import { Alert, Button, Input, Modal, Pagination, Popconfirm, Table } from 'ant-design-vue';
  import type { BasicQuery, Page } from '/@/api/model/baseModel';
  import type { Schema } from '/@/utils/tb/schema';
  import { validateSchema } from '/@/utils/tb/schema';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import SchemaFields from './SchemaFields.vue';
  import { PartialManagementSave } from '/@/utils/tb/managementErrors';
  const props = defineProps<{
    title: string;
    readOnly?: boolean;
    columns: any[];
    list: (query: BasicQuery) => Promise<Page<any>>;
    get: (id: string) => Promise<any>;
    persist: (value: any) => Promise<any>;
    destroy: (id: string) => Promise<any>;
    create: () => any;
    schema?: Schema | ((value: any) => Schema);
    validate?: (value: any) => void;
  }>();
  const items = ref<any[]>([]),
    page = ref(1),
    total = ref(0),
    search = ref(''),
    loading = ref(false),
    busy = ref(false),
    open = ref(false),
    draft = ref<any>(),
    error = ref(''),
    formError = ref('');
  let lifecycle = 0,
    request = 0,
    editor = 0;
  const schemaFor = (v: any): Schema => (typeof props.schema === 'function' ? props.schema(v) : props.schema || {});
  function cell(record: any, key: any) {
    return (Array.isArray(key) ? key : [key]).reduce((v, k) => v?.[k], record);
  }
  async function load(next = page.value) {
    const ticket = ++request,
      current = lifecycle;
    loading.value = true;
    error.value = '';
    page.value = next;
    try {
      const result = await props.list({
        page: next - 1,
        pageSize: 20,
        textSearch: search.value,
        sortProperty: 'name',
        sortOrder: 'ASC',
      });
      if (current !== lifecycle || ticket !== request) return;
      items.value = result.data;
      total.value = result.totalElements;
    } catch {
      if (current === lifecycle && ticket === request) error.value = `${props.title}列表加载失败`;
    } finally {
      if (current === lifecycle && ticket === request) loading.value = false;
    }
  }
  async function edit(id?: string) {
    if (busy.value) return;
    const ticket = ++editor,
      current = lifecycle;
    draft.value = undefined;
    formError.value = '';
    open.value = true;
    if (!id) {
      draft.value = cloneDraft(props.create());
      return;
    }
    busy.value = true;
    try {
      const result = await props.get(id);
      if (current === lifecycle && ticket === editor) draft.value = cloneDraft(result);
    } catch {
      if (current === lifecycle && ticket === editor) formError.value = '配置读取失败，请关闭后重试';
    } finally {
      if (current === lifecycle && ticket === editor) busy.value = false;
    }
  }
  function cancel() {
    if (busy.value) return;
    editor++;
    open.value = false;
    draft.value = undefined;
    formError.value = '';
  }
  async function save() {
    if (busy.value || props.readOnly || !draft.value) return;
    const value = cloneDraft(draft.value);
    try {
      const errors = validateSchema(value, schemaFor(value));
      if (errors.length) throw new Error(errors[0]);
      props.validate?.(value);
    } catch (e) {
      formError.value = e instanceof Error ? e.message : '配置无效';
      return;
    }
    const ticket = editor,
      current = lifecycle;
    busy.value = true;
    formError.value = '';
    try {
      await props.persist(value);
      if (current !== lifecycle || ticket !== editor) return;
      open.value = false;
      draft.value = undefined;
      await load();
    } catch (e) {
      if (current === lifecycle && ticket === editor)
        if (e instanceof PartialManagementSave) {
          draft.value = cloneDraft(e.record);
          formError.value = e.message;
        } else formError.value = '保存失败，请检查权限、配置及版本冲突；草稿已保留';
    } finally {
      if (current === lifecycle && ticket === editor) busy.value = false;
    }
  }
  async function remove(id: string) {
    if (busy.value || props.readOnly) return;
    const current = lifecycle;
    busy.value = true;
    try {
      await props.destroy(id);
      if (current === lifecycle) await load();
    } catch {
      if (current === lifecycle) error.value = '删除失败，请检查权限和实体引用';
    } finally {
      if (current === lifecycle) busy.value = false;
    }
  }
  onMounted(() => load());
  onBeforeUnmount(() => {
    lifecycle++;
    editor++;
    draft.value = undefined;
    items.value = [];
  });
  defineExpose({ load, edit });
</script>
