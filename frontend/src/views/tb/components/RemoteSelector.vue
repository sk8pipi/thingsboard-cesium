<template>
  <Select
    :value="value"
    :mode="multiple ? 'multiple' : undefined"
    :options="options"
    :disabled="disabled"
    :loading="loading"
    show-search
    :filter-option="false"
    allow-clear
    style="width: 100%"
    :placeholder="placeholder || '搜索并选择'"
    @search="search"
    @change="emit('update:value', $event)"
  />
  <div class="flex gap-2 my-1"
    ><Button size="small" :disabled="disabled || loading || page === 1" @click="load(page - 1)">上一页</Button>
    <span>{{ page }} / {{ Math.max(1, Math.ceil(total / 20)) }}</span
    ><Button size="small" :disabled="disabled || loading || page * 20 >= total" @click="load(page + 1)"
      >下一页</Button
    ></div
  >
  <Alert v-if="error" :message="error" type="error" />
</template>
<script setup lang="ts">
  import { ref, computed, watch, onBeforeUnmount } from 'vue';
  import { Select, Button, Alert } from 'ant-design-vue';
  import type { BasicQuery, Page } from '/@/api/model/baseModel';
  const props = defineProps<{
      value?: string | string[];
      multiple?: boolean;
      disabled?: boolean;
      placeholder?: string;
      source: (q: BasicQuery) => Promise<Page<any>>;
      label?: (v: any) => string;
    }>(),
    emit = defineEmits(['update:value']);
  const entries = ref<any[]>([]),
    retained = ref<any[]>([]),
    page = ref(1),
    total = ref(0),
    loading = ref(false),
    error = ref('');
  let query = 0,
    text = '';
  const selected = computed(() => (Array.isArray(props.value) ? props.value : props.value ? [props.value] : []));
  const options = computed(() => {
    const map = new Map([...retained.value, ...entries.value].map((v) => [v.value, v]));
    for (const id of selected.value) if (!map.has(id)) map.set(id, { value: id, label: id });
    return Array.from(map.values());
  });
  function search(value: string) {
    text = value;
    load(1);
  }
  async function load(next = 1) {
    retained.value = options.value.filter((v) => selected.value.includes(v.value));
    const ticket = ++query;
    loading.value = true;
    page.value = next;
    error.value = '';
    try {
      const result = await props.source({
        page: next - 1,
        pageSize: 20,
        textSearch: text,
        sortProperty: 'createdTime',
        sortOrder: 'DESC',
      });
      if (ticket !== query) return;
      entries.value = result.data.map((v) => ({
        value: v.id.id,
        label: props.label?.(v) || v.name || v.title || v.pkgName || v.id.id,
      }));
      total.value = result.totalElements;
    } catch {
      if (ticket === query) error.value = '目录加载失败';
    } finally {
      if (ticket === query) loading.value = false;
    }
  }
  watch(
    () => props.source,
    () => load(1),
    { immediate: true },
  );
  onBeforeUnmount(() => {
    query++;
    retained.value = [];
    entries.value = [];
  });
</script>
