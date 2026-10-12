<template>
  <Space class="my-3"
    ><Select
      v-model:value="status"
      allow-clear
      placeholder="全部状态"
      :options="statuses.map((value) => ({ value, label: value }))"
      style="width: 180px"
      @change="
        page = 1;
        load();
      "
    /><Input
      v-model:value="search"
      placeholder="搜索命令"
      @press-enter="
        page = 1;
        load();
      "
    /><Button @click="load">刷新</Button></Space
  >
  <Alert v-if="error" :message="error" type="error" />
  <Table
    :data-source="records"
    :columns="columns"
    :row-key="(r) => r.id.id"
    :loading="busy"
    :pagination="{ current: page, pageSize: 20, total, showSizeChanger: false }"
    @change="changePage"
  >
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'actions'"
        ><Button size="small" @click="detail(record)">详情</Button
        ><Popconfirm v-if="admin" title="删除此持久化 RPC？" @confirm="remove(record)"
          ><Button danger size="small">删除</Button></Popconfirm
        ></template
      >
    </template>
  </Table>
  <Modal v-model:open="detailOpen" title="持久化 RPC" :footer="null">
    <pre class="max-h-96 overflow-auto">{{ details }}</pre>
  </Modal>
</template>
<script setup lang="ts">
  import { ref, watch, onBeforeUnmount } from 'vue';
  import { Table, Space, Select, Input, Button, Alert, Modal, Popconfirm } from 'ant-design-vue';
  import { getPersistedRpcByDevice, getPersistedRpc, deletePersistedRpc } from '/@/api/tb/rpc';
  import { usePermission } from '/@/hooks/web/usePermission';
  import { Authority } from '/@/enums/authorityEnum';
  const props = defineProps<{ deviceId: string }>();
  const { hasPermission } = usePermission(),
    admin = hasPermission(Authority.TENANT_ADMIN);
  const statuses = ['QUEUED', 'SENT', 'DELIVERED', 'SUCCESSFUL', 'TIMEOUT', 'EXPIRED', 'FAILED', 'DELETED'];
  const status = ref<string>(),
    search = ref(''),
    records = ref<any[]>([]),
    total = ref(0),
    page = ref(1),
    busy = ref(false),
    error = ref(''),
    details = ref(''),
    detailOpen = ref(false);
  const columns = [
    { title: '命令', dataIndex: ['request', 'method'] },
    { title: '状态', dataIndex: 'status' },
    { title: '创建时间', dataIndex: 'createdTime', customRender: ({ text }) => new Date(text).toLocaleString() },
    { title: '过期时间', dataIndex: 'expirationTime', customRender: ({ text }) => new Date(text).toLocaleString() },
    { title: '操作', key: 'actions' },
  ];
  let generation = 0;
  async function load() {
    const current = ++generation;
    busy.value = true;
    error.value = '';
    try {
      const result = await getPersistedRpcByDevice(props.deviceId, {
        page: page.value - 1,
        pageSize: 20,
        rpcStatus: status.value,
        textSearch: search.value,
        sortProperty: 'createdTime',
        sortOrder: 'DESC',
      });
      if (current === generation) {
        records.value = result.data;
        total.value = result.totalElements;
      }
    } catch {
      if (current === generation) error.value = '持久化 RPC 加载失败';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  function changePage(pagination: any) {
    page.value = pagination.current;
    load();
  }
  async function detail(record: any) {
    const current = generation;
    try {
      const data = await getPersistedRpc(record.id.id);
      if (current === generation) {
        details.value = JSON.stringify(data, null, 2);
        detailOpen.value = true;
      }
    } catch {
      error.value = 'RPC 详情读取失败';
    }
  }
  async function remove(record: any) {
    if (!admin) return;
    try {
      await deletePersistedRpc(record.id.id);
      load();
    } catch {
      error.value = 'RPC 删除失败';
    }
  }
  watch(
    () => props.deviceId,
    () => {
      page.value = 1;
      detailOpen.value = false;
      details.value = '';
      load();
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    generation++;
    details.value = '';
  });
</script>
