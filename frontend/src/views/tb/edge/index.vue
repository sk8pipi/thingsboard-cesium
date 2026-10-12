<template>
  <Alert v-if="enabled === false" class="m-4" message="后端未启用 Edge 支持。" type="warning" />
  <ManagementTable
    v-else-if="enabled"
    title="Edge 实例"
    :read-only="!admin"
    :columns="columns"
    :list="list"
    :get="getEdge"
    :persist="saveEdge"
    :destroy="deleteEdge"
    :create="create"
    :schema="schema"
    :validate="validate"
  >
    <template #toolbar="{ reload }">
      <Button v-if="admin" @click="importOpen = true">CSV 批量导入</Button>
      <BulkImportModal v-model:open="importOpen" kind="edge" @success="reload(1)" />
    </template>
    <template #actions="{ record }"
      ><Button size="small" @click="router.push(`/edges/${record.id.id}`)">资源与同步</Button></template
    >
    <template #form="{ value, busy }">
      <Alert type="info" message="新建实例要求已存在 EDGE 根规则链模板。凭证用于 Edge 连接平台，请妥善保管。" />
      <SchemaFields :value="value" :schema="schema" :disabled="busy" />
    </template>
  </ManagementTable>
  <Alert v-else-if="error" class="m-4" :message="error" type="error" />
</template>
<script setup lang="ts">
  import { ref, onMounted, onBeforeUnmount } from 'vue';
  import { useRouter } from 'vue-router';
  import { Alert, Button } from 'ant-design-vue';
  import ManagementTable from '/@/views/tb/components/ManagementTable.vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import BulkImportModal from '/@/views/tb/components/BulkImportModal.vue';
  import { edgesEnabled, edgeList, getEdge, saveEdge, deleteEdge } from '/@/api/tb/edge';
  import { useUserStore } from '/@/store/modules/user';
  import { usePermission } from '/@/hooks/web/usePermission';
  import { Authority } from '/@/enums/authorityEnum';
  import type { BasicQuery } from '/@/api/model/baseModel';
  import type { Schema } from '/@/utils/tb/schema';
  const router = useRouter(),
    user = useUserStore(),
    { hasPermission } = usePermission();
  const admin = hasPermission(Authority.TENANT_ADMIN),
    enabled = ref<boolean>(),
    error = ref(''),
    importOpen = ref(false);
  let alive = true;
  const list = (q: BasicQuery) => edgeList(q, admin ? undefined : user.getUserInfo?.customerId?.id);
  const columns = [
    { title: '名称', dataIndex: 'name' },
    { title: '类型', dataIndex: 'type' },
    { title: '标签', dataIndex: 'label' },
    { title: '客户', dataIndex: 'customerTitle' },
    { title: '操作', key: 'actions' },
  ];
  const schema: Schema = {
    name: { label: '名称', required: true },
    type: { label: '类型', required: true },
    label: { label: '标签' },
    routingKey: { label: '路由键', required: true },
    secret: { label: '连接密钥', kind: 'secret', required: true },
    additionalInfo: { label: '附加信息', kind: 'object', fields: { description: { label: '描述' } } },
  };
  function create() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const bytes = crypto.getRandomValues(new Uint8Array(20));
    return {
      name: '',
      type: 'default',
      label: '',
      routingKey: crypto.randomUUID(),
      secret: Array.from(bytes, (b) => chars[b % chars.length]).join(''),
      additionalInfo: {},
    };
  }
  function validate(v: any) {
    for (const key of ['name', 'type', 'label']) if (v[key]?.length > 255) throw new Error(`${key}最多255字符`);
  }
  onMounted(async () => {
    try {
      const result = await edgesEnabled();
      if (alive) enabled.value = result;
    } catch {
      if (alive) error.value = 'Edge 能力查询失败';
    }
  });
  onBeforeUnmount(() => {
    alive = false;
  });
</script>
