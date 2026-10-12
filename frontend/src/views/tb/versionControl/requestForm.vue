<template>
  <SchemaFields :value="value" :schema="baseSchema" :disabled="disabled" />
  <template v-if="value.type === 'SINGLE_ENTITY'">
    <SchemaFields
      :value="value[restore ? 'externalEntityId' : 'entityId']"
      :schema="entitySchema"
      :disabled="disabled"
    />
    <Button v-if="restore" class="my-2" :loading="loading" :disabled="disabled" @click="loadInfo"
      >检查版本内数据</Button
    >
    <Alert v-if="error" :message="error" type="error" />
    <SchemaFields
      :value="value.config"
      :schema="relatedSchema(value[restore ? 'externalEntityId' : 'entityId'].entityType, restore, info)"
      :disabled="disabled || (restore && !info)"
    />
  </template>
  <template v-else>
    <Checkbox.Group
      :value="Object.keys(value.entityTypes || {})"
      :options="vcTypes"
      :disabled="disabled"
      @change="selectTypes"
    />
    <div v-for="(config, type) in value.entityTypes" :key="type" class="border p-3 my-3"
      ><strong>{{ type }}</strong
      ><SchemaFields :value="config" :schema="vcTypeSchema(String(type), restore)" :disabled="disabled"
    /></div>
  </template>
</template>
<script setup lang="ts">
  import { ref, computed, watch, onBeforeUnmount } from 'vue';
  import { Checkbox, Button, Alert } from 'ant-design-vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import { vcEntityInfo } from '/@/api/tb/versionControl';
  import { vcTypes, vcTypeSchema, relatedSchema, relatedDefaults, uuidPattern } from '/@/utils/tb/versionControl';
  import type { Schema } from '/@/utils/tb/schema';
  const props = defineProps<{ value: any; restore?: boolean; disabled?: boolean }>(),
    info = ref<any>(),
    loading = ref(false),
    error = ref('');
  let query = 0;
  const entitySchema: Schema = {
    entityType: { label: '实体类型', options: vcTypes, required: true },
    id: { label: props.restore ? '外部实体UUID' : '平台实体UUID', required: true, pattern: uuidPattern },
  };
  const baseSchema = computed<Schema>(() => ({
    type: {
      label: '操作范围',
      options: props.restore ? ['SINGLE_ENTITY', 'ENTITY_TYPE'] : ['SINGLE_ENTITY', 'COMPLEX'],
      required: true,
      onChange(v) {
        v.entityId ??= { entityType: 'DEVICE', id: '' };
        v.externalEntityId ??= { entityType: 'DEVICE', id: '' };
        v.config ??= {};
        v.entityTypes ??= {};
      },
    },
    ...(props.restore
      ? {
          versionId: { label: '版本ID', required: true },
          rollbackOnError: { label: '出错回滚', kind: 'boolean' as const, visible: (v) => v.type === 'ENTITY_TYPE' },
        }
      : {
          versionName: { label: '提交说明', required: true },
          branch: { label: '分支', required: true },
          syncStrategy: {
            label: '总体同步策略',
            options: ['MERGE', 'OVERWRITE'],
            required: true,
            visible: (v) => v.type === 'COMPLEX',
          },
        }),
  }));
  function selectTypes(types: any[]) {
    props.value.entityTypes = Object.fromEntries(
      types.map((type) => [
        type,
        props.value.entityTypes[type] || {
          ...relatedDefaults(type, props.restore),
          ...(props.restore
            ? { removeOtherEntities: false, findExistingEntityByName: true }
            : { allEntities: true, entityIds: [] }),
        },
      ]),
    );
  }
  async function loadInfo() {
    if (loading.value || props.disabled) return;
    const entity = props.value.externalEntityId;
    if (
      !vcTypes.includes(entity?.entityType) ||
      !new RegExp(uuidPattern).test(entity?.id || '') ||
      !props.value.versionId
    ) {
      error.value = '请先选择版本及实体';
      return;
    }
    const ticket = ++query;
    loading.value = true;
    error.value = '';
    try {
      const data = await vcEntityInfo(props.value.versionId, entity.entityType, entity.id);
      if (ticket !== query) return;
      info.value = data;
      const allowed = relatedSchema(entity.entityType, true, data);
      for (const name of ['Relations', 'Attributes', 'Credentials', 'CalculatedFields'])
        props.value.config['load' + name] = !!allowed['load' + name];
    } catch {
      if (ticket === query) error.value = '版本数据能力检查失败';
    } finally {
      if (ticket === query) loading.value = false;
    }
  }
  watch(
    () => [
      props.value,
      props.value.type,
      props.value.versionId,
      props.value.externalEntityId?.entityType,
      props.value.externalEntityId?.id,
      props.value.entityId?.entityType,
    ],
    () => {
      query++;
      info.value = undefined;
      loading.value = false;
      error.value = '';
      if (props.restore && props.value.type === 'SINGLE_ENTITY')
        for (const key of Object.keys(props.value.config || {}))
          if (key.startsWith('load')) props.value.config[key] = false;
      if (props.value.type === 'SINGLE_ENTITY' && !props.restore) {
        const allowed = relatedSchema(props.value.entityId?.entityType);
        for (const name of ['Relations', 'Attributes', 'Credentials', 'CalculatedFields'])
          if (!allowed['save' + name]) props.value.config['save' + name] = false;
      }
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    query++;
  });
</script>
