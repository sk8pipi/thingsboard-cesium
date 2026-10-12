<template>
  <Input.TextArea
    :value="value"
    :disabled="disabled"
    :rows="4"
    :class="{ concealed: !revealed }"
    autocomplete="off"
    @change="emit('update:value', $event.target.value)"
  />
  <Checkbox v-model:checked="revealed" class="my-1">显示内容</Checkbox>
</template>
<script setup lang="ts">
  import { ref } from 'vue';
  import { Input, Checkbox } from 'ant-design-vue';
  defineProps<{ value?: string; disabled?: boolean }>();
  const emit = defineEmits(['update:value']);
  const revealed = ref(false);
</script>
<style scoped>
  .concealed {
    -webkit-text-security: disc;
  }
</style>
