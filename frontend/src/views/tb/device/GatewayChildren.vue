<template>
  <Space
    ><Button @click="scan" :loading="busy">扫描当前子设备</Button><Button v-if="busy" @click="stop">停止</Button></Space
  >
  <p>按 lastConnectedGateway 检查当前归属。Created 关系只表示创建来源；在线状态不证明网关链路正在连接。</p>
  <p>{{ status }}</p
  ><Alert v-if="error" :message="error" type="error" />
  <Table :data-source="devices" :columns="columns" :row-key="(r) => r.id.id" :pagination="{ pageSize: 20 }" />
</template>
<script setup lang="ts">
  import { ref, onBeforeUnmount, watch } from 'vue';
  import { Table, Button, Space, Alert } from 'ant-design-vue';
  import { getTenantDeviceInfoList, getCustomerDeviceInfoList } from '/@/api/tb/device';
  import { useUserStore } from '/@/store/modules/user';
  const props = defineProps<{ gatewayId: string }>();
  const store = useUserStore(),
    devices = ref<any[]>([]),
    error = ref(''),
    status = ref('点击扫描读取当前账号可见设备目录。'),
    busy = ref(false);
  const columns = [
    { title: '设备', dataIndex: 'name' },
    { title: '设备配置', dataIndex: 'deviceProfileName' },
    { title: '标签', dataIndex: 'label' },
    { title: '平台活跃', dataIndex: 'active', customRender: ({ text }) => (text ? '是' : '否') },
  ];
  let generation = 0;
  function stop() {
    generation++;
    busy.value = false;
  }
  watch(
    () => props.gatewayId,
    () => {
      stop();
      devices.value = [];
      error.value = '';
    },
  );
  onBeforeUnmount(stop);
  async function scan() {
    if (busy.value) return;
    const current = ++generation;
    busy.value = true;
    devices.value = [];
    error.value = '';
    try {
      let page = 0,
        hasNext = true,
        read = 0;
      while (hasNext && current === generation) {
        const params = { page, pageSize: 100, sortProperty: 'createdTime', sortOrder: 'ASC' as const };
        const result =
          store.getUserInfo.authority === 'CUSTOMER_USER'
            ? await getCustomerDeviceInfoList(params, store.getUserInfo.customerId.id)
            : await getTenantDeviceInfoList(params);
        if (current !== generation) return;
        devices.value.push(
          ...result.data.filter((d: any) => d.additionalInfo?.lastConnectedGateway === props.gatewayId),
        );
        read += result.data.length;
        status.value = `已读取 ${read} 台设备，发现 ${devices.value.length} 台子设备`;
        hasNext = result.hasNext;
        page++;
      }
      if (current === generation) status.value += '；扫描完成';
    } catch {
      if (current === generation) error.value = '扫描失败，当前结果不完整，请重试';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
</script>
