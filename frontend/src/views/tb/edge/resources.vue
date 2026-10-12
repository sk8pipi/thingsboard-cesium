<template>
  <Alert v-if="error" :message="error" type="error" class="mb-3" />
  <div class="flex gap-2 my-3">
    <Select v-model:value="kind" :options="kinds" :disabled="busy" style="width: 160px" @change="reset" />
    <Input v-model:value="search" placeholder="搜索已分配资源" @press-enter="load(1)" />
    <Button :loading="loading" @click="load(1)">查询</Button>
    <Button v-if="admin" :disabled="busy" @click="openAssign">分配资源</Button>
  </div>
  <Table :data-source="items" :columns="columns" row-key="id.id" :pagination="false" :loading="loading">
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'actions' && admin">
        <Popconfirm title="确认解除此资源分配？" @confirm="change(record.id.id, false)"
          ><Button size="small" danger :disabled="busy">解除</Button></Popconfirm
        >
        <Popconfirm
          v-if="kind === 'ruleChains' && record.type === 'EDGE'"
          title="设为此 Edge 的根规则链？"
          @confirm="setRoot(record.id.id)"
        >
          <Button size="small" :disabled="busy">根链</Button>
        </Popconfirm>
      </template>
      <span v-else-if="column.key === 'name'">{{ record.name || record.title }}</span>
    </template>
  </Table>
  <Pagination class="my-3" :current="page" :page-size="20" :total="total" :show-size-changer="false" @change="load" />
  <Modal
    :open="assignOpen"
    title="选择租户资源"
    :confirm-loading="busy"
    :closable="!busy"
    :keyboard="!busy"
    :cancel-button-props="{ disabled: busy }"
    :mask-closable="false"
    @cancel="closeAssign"
    @ok="change(selected, true)"
  >
    <Alert v-if="assignError" :message="assignError" type="error" />
    <Input v-model:value="catalogSearch" :disabled="busy" placeholder="资源名称" @press-enter="loadCatalog(1)" />
    <Button class="my-2" :loading="catalogLoading" :disabled="busy" @click="loadCatalog(1)">搜索</Button>
    <Select v-model:value="selected" :disabled="busy" :options="catalog" style="width: 100%" placeholder="选择资源" />
    <Pagination
      class="my-3"
      :current="catalogPage"
      :page-size="20"
      :total="catalogTotal"
      :show-size-changer="false"
      :disabled="busy"
      @change="loadCatalog"
    />
  </Modal>
</template>
<script setup lang="ts">
  import { ref, computed, watch, onBeforeUnmount } from 'vue';
  import { Alert, Button, Input, Select, Table, Pagination, Modal, Popconfirm } from 'ant-design-vue';
  import { getEdgeDeviceInfoList, assignDeviceToEdge, unAssignDeviceFromEdge } from '/@/api/tb/device';
  import { getEdgeAssetList, assignAssetToEdge, unAssignAssetFromEdge } from '/@/api/tb/asset';
  import { getEdgeEntityViews, assignEntityViewToEdge, unAssignEntityViewFromEdge } from '/@/api/tb/entityView';
  import { assignRuleChainToEdge } from '/@/api/tb/ruleChain';
  import { edgeDashboards, edgeRuleChains, assignDashboardEdge, edgeRootChain } from '/@/api/tb/edge';
  import { defHttp } from '/@/utils/http/axios';
  const props = defineProps<{ id: string; admin: boolean }>(),
    emit = defineEmits(['updated']);
  const kind = ref('devices'),
    search = ref(''),
    items = ref<any[]>([]),
    page = ref(1),
    total = ref(0),
    loading = ref(false),
    busy = ref(false),
    error = ref(''),
    assignOpen = ref(false),
    selected = ref<string>(),
    catalog = ref<any[]>([]),
    catalogSearch = ref(''),
    catalogPage = ref(1),
    catalogTotal = ref(0),
    catalogLoading = ref(false),
    assignError = ref('');
  let generation = 0,
    query = 0,
    catalogQuery = 0;
  const kinds = computed(() => [
    { value: 'devices', label: '设备' },
    { value: 'assets', label: '资产' },
    { value: 'entityViews', label: '实体视图' },
    { value: 'dashboards', label: '仪表盘' },
    ...(props.admin ? [{ value: 'ruleChains', label: '规则链' }] : []),
  ]);
  const columns = [
    { title: '名称', key: 'name' },
    { title: '类型', dataIndex: 'type' },
    { title: '操作', key: 'actions' },
  ];
  async function load(next = page.value) {
    const current = generation,
      ticket = ++query;
    loading.value = true;
    error.value = '';
    page.value = next;
    const q = {
      page: next - 1,
      pageSize: 20,
      textSearch: search.value,
      sortProperty: 'createdTime',
      sortOrder: 'DESC' as const,
    };
    try {
      const result =
        kind.value === 'devices'
          ? await getEdgeDeviceInfoList(q, props.id)
          : kind.value === 'assets'
            ? await getEdgeAssetList(q, props.id)
            : kind.value === 'entityViews'
              ? await getEdgeEntityViews(q, props.id)
              : kind.value === 'dashboards'
                ? await edgeDashboards(props.id, q)
                : await edgeRuleChains(props.id, q);
      if (current !== generation || ticket !== query) return;
      items.value = result.data;
      total.value = result.totalElements;
    } catch {
      if (current === generation && ticket === query) error.value = '已分配资源加载失败';
    } finally {
      if (current === generation && ticket === query) loading.value = false;
    }
  }
  function reset() {
    generation++;
    busy.value = false;
    items.value = [];
    search.value = '';
    closeAssign();
    load(1);
  }
  function closeAssign() {
    if (busy.value) return;
    catalogQuery++;
    assignOpen.value = false;
    catalog.value = [];
    selected.value = undefined;
  }
  function openAssign() {
    assignOpen.value = true;
    assignError.value = '';
    selected.value = undefined;
    catalogSearch.value = '';
    loadCatalog(1);
  }
  async function loadCatalog(next = 1) {
    const current = generation,
      ticket = ++catalogQuery;
    catalogLoading.value = true;
    catalogPage.value = next;
    const path = {
      devices: '/api/tenant/deviceInfos',
      assets: '/api/tenant/assetInfos',
      entityViews: '/api/tenant/entityViews',
      dashboards: '/api/tenant/dashboards',
      ruleChains: '/api/ruleChains',
    }[kind.value];
    try {
      const result: any = await defHttp.get({
        url: path,
        params: {
          page: next - 1,
          pageSize: 20,
          textSearch: catalogSearch.value,
          sortProperty: 'createdTime',
          sortOrder: 'DESC',
          ...(kind.value === 'ruleChains' ? { type: 'EDGE' } : {}),
        },
      });
      if (current !== generation || ticket !== catalogQuery) return;
      catalog.value = result.data.map((r) => ({ value: r.id.id, label: r.name || r.title }));
      catalogTotal.value = result.totalElements;
    } catch {
      if (current === generation && ticket === catalogQuery) assignError.value = '资源目录加载失败';
    } finally {
      if (current === generation && ticket === catalogQuery) catalogLoading.value = false;
    }
  }
  async function change(id: string | undefined, assign: boolean) {
    if (busy.value || !props.admin) return;
    if (!id) {
      assignError.value = '请选择资源';
      return;
    }
    const current = generation;
    busy.value = true;
    error.value = '';
    assignError.value = '';
    try {
      if (kind.value === 'devices') await (assign ? assignDeviceToEdge : unAssignDeviceFromEdge)(props.id, id);
      else if (kind.value === 'assets') await (assign ? assignAssetToEdge : unAssignAssetFromEdge)(props.id, id);
      else if (kind.value === 'entityViews')
        await (assign ? assignEntityViewToEdge : unAssignEntityViewFromEdge)(props.id, id);
      else if (kind.value === 'dashboards') await assignDashboardEdge(props.id, id, assign);
      else await assignRuleChainToEdge(props.id, id, assign);
      if (current !== generation) return;
      assignOpen.value = false;
      selected.value = undefined;
      await load();
      emit('updated');
    } catch {
      if (current === generation) {
        error.value = '资源分配操作失败，请检查归属、权限和规则链引用';
        assignError.value = error.value;
      }
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  async function setRoot(id: string) {
    if (busy.value || !props.admin) return;
    const current = generation;
    busy.value = true;
    try {
      await edgeRootChain(props.id, id);
      if (current === generation) emit('updated');
    } catch {
      if (current === generation) error.value = '设置根规则链失败';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  watch(
    () => props.id,
    () => {
      generation++;
      busy.value = false;
      reset();
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    generation++;
    catalogQuery++;
  });
</script>
