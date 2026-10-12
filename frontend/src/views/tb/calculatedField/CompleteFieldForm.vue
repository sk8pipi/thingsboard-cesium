<template>
  <BasicModal
    v-bind="$attrs"
    @register="registerModal"
    title="计算字段 / 报警规则"
    :width="900"
    :show-footer="true"
    :show-ok-btn="canEdit"
    :mask-closable="false"
    @ok="save"
    @cancel="clear"
  >
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <template v-if="draft">
      <Input
        v-model:value="draft.name"
        :disabled="busy || !canEdit"
        :maxlength="255"
        :placeholder="draft.type === 'ALARM' ? '报警类型（名称）' : '计算字段名称'"
        class="mb-3"
      />
      <Select
        :value="draft.type"
        :disabled="busy || !!draft.id || !canEdit || alarmOnly"
        :options="fieldTypes.map((value) => ({ value, label: fieldTypeLabels[value] }))"
        class="w-full mb-3"
        @change="changeType"
      />
      <div v-if="!draft.entityId?.id" class="border p-3 mb-3">
        <Select
          v-model:value="entityType"
          :disabled="busy"
          :options="entityTypes.map((value) => ({ value, label: value }))"
          class="w-full mb-2"
        />
        <Input v-model:value="entityUuid" :disabled="busy" placeholder="目标实体 UUID" />
      </div>
      <DebugSetting v-model:value="draft.debugSettings" :in-form="true" />
      <SchemaFields :value="draft.configuration" :schema="schema" :disabled="busy || !canEdit" />
      <p v-if="draft.type.includes('AGGREGATION')">间隔还受当前租户配置限制；服务器会验证实际允许的最小间隔。</p>
      <template v-if="scripts.length">
        <Select
          v-model:value="scriptIndex"
          :options="scripts.map((s, value) => ({ value, label: s.label }))"
          class="w-full my-3"
        />
        <ScriptTest
          :configuration="draft.configuration"
          :expression="scripts[scriptIndex]?.expression || scripts[0].expression"
        />
      </template>
    </template>
  </BasicModal>
</template>
<script setup lang="ts">
  import { computed, onBeforeUnmount, ref } from 'vue';
  import { cloneDeep } from 'lodash-es';
  import { Alert, Input, Select, message } from 'ant-design-vue';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { useUserStore } from '/@/store/modules/user';
  import { getCalculatedFieldById, saveCalculatedField } from '/@/api/tb/calculatedField';
  import {
    calculatedSchema,
    calculatedScripts,
    fieldTypes,
    fieldTypeLabels,
    newCalculatedConfiguration,
    normalizeCalculated,
    validateCalculated,
  } from '/@/utils/tb/calculatedFieldSchemas';
  import SchemaFields from '../components/SchemaFields.vue';
  import DebugSetting from './debugSetting.vue';
  import ScriptTest from './ScriptTest.vue';
  const emit = defineEmits(['register', 'success']);
  const user = useUserStore();
  const draft = ref<any>();
  const busy = ref(false);
  const error = ref('');
  const alarmOnly = ref(false);
  const entityType = ref('DEVICE');
  const entityUuid = ref('');
  const entityTypes = computed(() =>
    alarmOnly.value
      ? ['DEVICE', 'ASSET', 'DEVICE_PROFILE', 'ASSET_PROFILE', 'CUSTOMER']
      : ['DEVICE', 'ASSET', 'DEVICE_PROFILE', 'ASSET_PROFILE'],
  );
  const canEdit = computed(() => user.getAuthority === 'TENANT_ADMIN');
  const schema = computed(() => calculatedSchema(draft.value?.type || 'SIMPLE', draft.value?.configuration));
  const scripts = computed(() => calculatedScripts(draft.value?.configuration));
  const scriptIndex = ref(0);
  const drafts: Record<string, any> = {};
  let epoch = 0;
  const [registerModal, { closeModal, setModalProps }] = useModalInner(async (data) => {
    const current = ++epoch;
    draft.value = undefined;
    error.value = '';
    entityUuid.value = '';
    Object.keys(drafts).forEach((k) => delete drafts[k]);
    busy.value = true;
    try {
      const value: any = data.id?.id
        ? await getCalculatedFieldById(data.id.id)
        : {
            name: '',
            tenantId: cloneDeep(user.getUserInfo.tenantId),
            entityId: cloneDeep(data.entityId),
            type: data.type || 'SIMPLE',
            debugSettings: { failuresEnabled: true, allEnabled: false },
          };
      if (!value.configuration) value.configuration = newCalculatedConfiguration(value.type);
      if (current === epoch) {
        draft.value = cloneDeep(value);
        alarmOnly.value = value.type === 'ALARM';
      }
    } catch {
      if (current === epoch) error.value = '配置读取失败';
    } finally {
      if (current === epoch) busy.value = false;
    }
  });
  function clear() {
    epoch++;
    draft.value = undefined;
    error.value = '';
    Object.keys(drafts).forEach((k) => delete drafts[k]);
  }
  onBeforeUnmount(clear);
  function changeType(type: any) {
    if (!draft.value || draft.value.id) return;
    drafts[draft.value.type] = cloneDeep(draft.value.configuration);
    draft.value.type = type;
    draft.value.configuration = drafts[type] || newCalculatedConfiguration(type);
  }
  async function save() {
    if (busy.value || !draft.value || !canEdit.value) return;
    const value = cloneDeep(draft.value);
    error.value = '';
    const errors = validateCalculated(value.type, value.configuration);
    if (!value.name?.trim()) errors.push('名称不能为空');
    if (!value.entityId?.id) value.entityId = { entityType: entityType.value, id: entityUuid.value };
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.entityId.id || ''))
      errors.push('目标实体 UUID 无效');
    if (value.entityId.entityType === 'CUSTOMER' && value.type !== 'ALARM') errors.push('客户只支持报警规则');
    if (errors.length) {
      error.value = errors.join('；');
      return;
    }
    value.configuration = normalizeCalculated(value.configuration);
    value.configuration.type = value.type;
    value.name = value.name.trim();
    busy.value = true;
    setModalProps({ confirmLoading: true });
    const current = epoch;
    try {
      const saved = await saveCalculatedField(value);
      await getCalculatedFieldById(saved.id.id);
      if (current === epoch) {
        emit('success', saved);
        message.success('已保存');
        clear();
        closeModal();
      }
    } catch {
      if (current === epoch) error.value = '保存失败，请检查配置、租户限制和权限，重新加载确认状态';
    } finally {
      busy.value = false;
      setModalProps({ confirmLoading: false });
    }
  }
</script>
