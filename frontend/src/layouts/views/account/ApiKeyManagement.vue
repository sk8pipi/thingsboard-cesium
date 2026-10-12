<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <div class="flex gap-3 mb-3">
      <Button type="primary" :disabled="busy" @click="openCreate">创建 API Key</Button>
      <Input v-model:value="search" placeholder="搜索描述" allow-clear @press-enter="load(1)" />
      <Button :loading="loading" @click="load(1)">查询</Button>
    </div>
    <Table :columns="columns" :data-source="items" :loading="loading" :pagination="false" row-key="id.id">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'expirationTime'">{{
          record.expirationTime ? new Date(record.expirationTime).toLocaleString() : '永不过期'
        }}</template>
        <template v-if="column.key === 'status'">{{
          record.expired ? '已过期' : record.enabled ? '启用' : '禁用'
        }}</template>
        <template v-if="column.key === 'actions'">
          <Button size="small" :disabled="busy" @click="edit(record)">编辑描述</Button>
          <Button size="small" :disabled="busy || record.expired" @click="toggle(record)">{{
            record.enabled ? '禁用' : '启用'
          }}</Button>
          <Popconfirm title="删除后无法恢复，确认删除？" @confirm="remove(record)"
            ><Button size="small" danger :disabled="busy">删除</Button></Popconfirm
          >
        </template>
      </template>
    </Table>
    <Pagination
      v-model:current="page"
      :total="total"
      :page-size="10"
      :show-size-changer="false"
      class="mt-3"
      @change="load"
    />
    <Modal
      :open="dialog"
      :title="editing ? '编辑描述' : '创建 API Key'"
      :confirm-loading="busy"
      :mask-closable="false"
      @cancel="cancel"
      @ok="save"
    >
      <Input v-model:value="description" :maxlength="255" placeholder="用途描述（必填）" :disabled="busy" />
      <template v-if="!editing">
        <Checkbox v-model:checked="neverExpires" class="my-3" :disabled="busy">永不过期</Checkbox>
        <input v-if="!neverExpires" v-model="expires" type="datetime-local" :disabled="busy" />
      </template>
    </Modal>
    <Modal
      :open="!!oneTimeKey"
      title="请立即保存 API Key"
      :footer="null"
      :mask-closable="false"
      @cancel="oneTimeKey = ''"
    >
      <Alert type="warning" message="完整密钥仅显示这一次。关闭后无法再次查看，请保存到安全位置。" />
      <Input.TextArea :value="oneTimeKey" readonly class="my-3" />
      <Button @click="copyKey">复制密钥</Button><Button class="ml-2" @click="oneTimeKey = ''">已保存，关闭</Button>
    </Modal>
  </div>
</template>
<script setup lang="ts">
  import { onBeforeUnmount, ref, watch } from 'vue';
  import { Alert, Button, Checkbox, Input, Modal, Pagination, Popconfirm, Table, message } from 'ant-design-vue';
  import { useUserStore } from '/@/store/modules/user';
  import {
    deleteApiKey,
    enableApiKey,
    getUserApiKeys,
    saveApiKey,
    updateApiKeyDescription,
    type ApiKeyInfo,
  } from '/@/api/tb/apiKey';
  const user = useUserStore();
  const items = ref<ApiKeyInfo[]>([]);
  const loading = ref(false);
  const busy = ref(false);
  const page = ref(1);
  const total = ref(0);
  const search = ref('');
  const error = ref('');
  const dialog = ref(false);
  const editing = ref<ApiKeyInfo>();
  const description = ref('');
  const neverExpires = ref(false);
  const expires = ref('');
  const oneTimeKey = ref('');
  let epoch = 0;
  let listEpoch = 0;
  const columns = [
    { title: '描述', dataIndex: 'description' },
    { title: '到期时间', key: 'expirationTime' },
    { title: '状态', key: 'status' },
    { title: '操作', key: 'actions' },
  ];
  const userId = () => user.getUserInfo?.id?.id;
  async function load(next = page.value) {
    const id = userId();
    const current = ++listEpoch;
    oneTimeKey.value = '';
    if (!id) {
      items.value = [];
      return;
    }
    page.value = next;
    loading.value = true;
    error.value = '';
    try {
      const result = await getUserApiKeys(id, {
        page: next - 1,
        pageSize: 10,
        textSearch: search.value,
        sortProperty: 'createdTime',
        sortOrder: 'DESC',
      });
      if (current === listEpoch) {
        items.value = result.data;
        total.value = result.totalElements;
      }
    } catch {
      if (current === listEpoch) error.value = '无法加载 API Key';
    } finally {
      if (current === listEpoch) loading.value = false;
    }
  }
  let alive = true;
  watch(
    userId,
    () => {
      epoch++;
      dialog.value = false;
      editing.value = undefined;
      description.value = '';
      oneTimeKey.value = '';
      items.value = [];
      load(1);
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    alive = false;
    epoch++;
    listEpoch++;
    oneTimeKey.value = '';
    editing.value = undefined;
  });
  function cancel() {
    if (busy.value) return;
    dialog.value = false;
    editing.value = undefined;
    description.value = '';
  }
  function openCreate() {
    oneTimeKey.value = '';
    editing.value = undefined;
    description.value = '';
    neverExpires.value = false;
    expires.value = '';
    dialog.value = true;
  }
  function edit(record: any) {
    oneTimeKey.value = '';
    editing.value = record;
    description.value = record.description;
    dialog.value = true;
  }
  async function save() {
    const id = userId();
    if (busy.value || !id) return;
    if (!description.value.trim()) {
      message.warning('请填写描述');
      return;
    }
    const expirationTime = neverExpires.value ? 0 : new Date(expires.value).getTime();
    if (
      !editing.value &&
      (!Number.isFinite(expirationTime) || (expirationTime !== 0 && expirationTime <= Date.now()))
    ) {
      message.warning('请选择未来的到期时间，或勾选永不过期');
      return;
    }
    busy.value = true;
    const current = epoch;
    const isCreate = !editing.value;
    try {
      const created = editing.value
        ? await updateApiKeyDescription(editing.value.id!.id, description.value.trim())
        : await saveApiKey({
            userId: { id, entityType: 'USER' },
            description: description.value.trim(),
            expirationTime,
            enabled: true,
          });
      if (current !== epoch || id !== userId()) return;
      dialog.value = false;
      editing.value = undefined;
      description.value = '';
      await load();
      if (isCreate && alive && 'value' in created && id === userId() && epoch === current)
        oneTimeKey.value = String(created.value || '');
    } catch {
      if (id === userId()) error.value = 'API Key 保存失败';
    } finally {
      busy.value = false;
    }
  }
  async function mutate(action: () => Promise<unknown>) {
    if (busy.value) return;
    busy.value = true;
    try {
      await action();
      await load();
    } catch {
      error.value = '操作失败，请刷新确认状态';
    } finally {
      busy.value = false;
    }
  }
  function toggle(record: any) {
    return mutate(() => enableApiKey(record.id!.id, !record.enabled));
  }
  function remove(record: any) {
    return mutate(() => deleteApiKey(record.id!.id));
  }
  async function copyKey() {
    try {
      await navigator.clipboard.writeText(oneTimeKey.value);
      message.success('已复制');
    } catch {
      message.warning('复制失败，请手动复制');
    }
  }
</script>
