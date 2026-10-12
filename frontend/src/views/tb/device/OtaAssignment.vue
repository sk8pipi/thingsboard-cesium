<template>
  <div class="my-3">
    <strong>OTA 分配</strong>
    <p v-if="!profileId">保存设备配置后可以选择兼容的 OTA 包。</p>
    <div v-for="type in ['FIRMWARE', 'SOFTWARE']" :key="type" class="my-2">
      {{ type === 'FIRMWARE' ? '固件' : '软件' }}
      <Select
        :value="value[field(type)]?.id"
        :options="options[type] || []"
        allow-clear
        show-search
        :filter-option="false"
        :disabled="!profileId || disabled"
        style="width: 100%"
        @search="load(type, $event)"
        @change="select(type, $event == null ? undefined : String($event))"
        placeholder="未分配 / 继承设备配置"
      />
    </div>
    <Alert v-if="error" :message="error" type="error" />
  </div>
</template>
<script setup lang="ts">
  import { ref, watch, onBeforeUnmount } from 'vue';
  import { Select, Alert } from 'ant-design-vue';
  import { getOtaPackageListByDeviceProfile, getOtaPackageInfoById } from '/@/api/tb/otaPackage';
  const props = defineProps<{ profileId?: string; value: any; disabled?: boolean }>();
  const options = ref<Record<string, any[]>>({}),
    error = ref('');
  let generation = 0;
  const sequences: Record<string, number> = {};
  const field = (type: string) => (type === 'FIRMWARE' ? 'firmwareId' : 'softwareId');
  function select(type: string, id?: string) {
    props.value[field(type)] = id ? { entityType: 'OTA_PACKAGE', id } : null;
  }
  async function load(type: string, textSearch = '') {
    if (!props.profileId) return;
    const current = generation,
      seq = (sequences[type] = (sequences[type] || 0) + 1);
    try {
      const page = await getOtaPackageListByDeviceProfile(props.profileId, type, { pageSize: 50, page: 0, textSearch });
      const selected = props.value[field(type)]?.id;
      const list = page.data
        .filter((p) => p.hasData || p.url)
        .map((p) => ({ value: p.id.id, label: `${p.title} ${p.tag || ''}` }));
      if (selected && !list.some((p) => p.value === selected)) {
        const p = await getOtaPackageInfoById(selected);
        list.push({ value: selected, label: `${p.title} ${p.tag || ''}` });
      }
      if (current === generation && seq === sequences[type]) options.value[type] = list;
    } catch {
      if (current === generation) error.value = 'OTA 包加载失败';
    }
  }
  watch(
    () => props.profileId,
    () => {
      generation++;
      error.value = '';
      options.value = {};
      load('FIRMWARE');
      load('SOFTWARE');
    },
    { immediate: true },
  );
  onBeforeUnmount(() => generation++);
</script>
