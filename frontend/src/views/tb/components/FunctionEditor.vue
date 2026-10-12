<template>
  <Input.TextArea
    :value="object ? value.body : value"
    :disabled="disabled"
    :rows="6"
    @change="body($event.target.value || '')"
  />
  <Button v-if="!object" :disabled="disabled" @click="emit('update:value', { body: value || '', modules: {} })"
    >配置平台脚本模块</Button
  >
  <template v-else>
    <p>模块别名会作为函数参数；链接只接受 tb-resource;/api/resource/js_module/tenant|system/资源键。</p>
    <SchemaFields
      :value="value"
      :schema="{ modules: { label: '模块映射', kind: 'map', item: { label: 'JS_MODULE链接' } } }"
      :disabled="disabled"
    />
  </template>
</template>
<script setup lang="ts">
  import { computed } from 'vue';
  import { Input, Button } from 'ant-design-vue';
  import SchemaFields from './SchemaFields.vue';
  const props = defineProps<{ value: any; disabled?: boolean }>();
  const emit = defineEmits(['update:value']);
  const object = computed(() => props.value && typeof props.value === 'object');
  function body(value: string) {
    emit('update:value', object.value ? { ...props.value, body: value } : value);
  }
</script>
