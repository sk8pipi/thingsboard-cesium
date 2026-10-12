<template>
  <BasicModal
    v-bind="$attrs"
    :showFooter="true"
    @register="registerModal"
    @cancel="handleCancel"
    @open-change="onOpen"
    @ok="handleSubmit"
    width="40%"
  >
    <template #title>
      <Icon :icon="getTitle.icon" class="pr-1 m-1" />
      <span> {{ getTitle.value }} - {{ descriptor?.name }} </span>
    </template>
    <Alert
      v-if="outputUsage.length"
      type="warning"
      :message="`输出标签被 ${outputUsage.length} 个调用节点使用，修改后请核对相关规则链。`"
    />
    <Form ref="formRef" :model="formState" layout="vertical">
      <Row :gutter="16">
        <Col :span="18">
          <Form.Item
            :label="t('tb.ruleChain.node.name')"
            name="name"
            :rules="[{ required: true, message: t('tb.ruleChain.node.nameRequired') }]"
          >
            <Input v-model:value="formState.name" :placeholder="t('tb.ruleChain.node.namePlaceholder')" />
          </Form.Item>
        </Col>
        <Col :span="6">
          <Form.Item label="&nbsp;" name="debugSettings">
            <DebugSetting v-model:value="formState.debugSettings" :edit-able="true" />
          </Form.Item>
        </Col>
      </Row>
      <Form.Item name="singletonMode" v-show="singletonModeShow">
        <Switch v-model:checked="formState.singletonMode" size="small" /><span class="ml-2">{{
          t('tb.ruleChain.node.singletonMode')
        }}</span>
      </Form.Item>

      <Form.Item label="执行队列" name="queueName"
        ><Select
          v-model:value="formState.queueName"
          allow-clear
          show-search
          :options="queueOptions"
          placeholder="沿用消息队列"
      /></Form.Item>
      <component
        v-if="!structured && !advanced"
        :key="nodeId"
        ref="compRef"
        :is="ruleChainTypes[formState.type]"
        :configuration="formState.configuration"
        :ruleChainId="formState.ruleChainId?.id"
        :rule-chain-type="chainType"
      />

      <Button v-if="!structured" class="my-2" @click="openAdvanced">{{
        advanced ? '完整配置已展开' : '编辑全部配置字段'
      }}</Button>
      <Alert v-if="advanced" message="全部配置保留当前节点版本；保存后由服务端执行版本升级。" />
      <SchemaFields v-if="structured || advanced" :value="formState.configuration" :schema="configurationSchema" />
      <Form.Item :label="t('tb.ruleChain.node.description')" :name="['additionalInfo', 'description']">
        <Textarea
          v-model:value="formState.additionalInfo.description"
          :placeholder="t('tb.ruleChain.node.descriptionPlaceholder')"
          :rows="3"
        />
      </Form.Item>

      <Form.Item name="type" v-show="false">
        <Input v-model:value="formState.type" />
      </Form.Item>
      <Form.Item :name="['additionalInfo', 'layoutX']" v-show="false">
        <InputNumber v-model:value="formState.additionalInfo.layoutX" />
      </Form.Item>
      <Form.Item :name="['additionalInfo', 'layoutY']" v-show="false">
        <InputNumber v-model:value="formState.additionalInfo.layoutY" />
      </Form.Item>
      <Form.Item name="configurationVersion" v-show="false">
        <InputNumber v-model:value="formState.configurationVersion" />
      </Form.Item>
    </Form>
  </BasicModal>
</template>

<script lang="ts">
  export default defineComponent({
    name: 'RuleChainNodeDataForm',
  });
</script>

<script lang="ts" setup>
  import { ref, unref, computed, defineComponent, reactive, getCurrentInstance, provide, onBeforeUnmount } from 'vue';
  import { router } from '/@/router';
  import { Icon } from '/@/components/Icon';
  import { useI18n } from '/@/hooks/web/useI18n';
  import { RuleNode, getRuleChainOutputLabelsUsage } from '/@/api/tb/ruleChain';
  import { useMessage } from '/@/hooks/web/useMessage';
  import { FormInstance } from 'ant-design-vue/lib/form';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { ComponentDescriptor } from '/@/api/tb/componentDescriptor';
  import { Form, Row, Col, Textarea, Input, Switch, InputNumber, Button, Alert, Select } from 'ant-design-vue';
  import ruleChainTypes from './nodeTpl/rule-chain-types.json';
  import { EntityType } from '/@/enums/entityTypeEnum';
  import DebugSetting from './components/DebugSetting.vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import { completeNodeSchema, structuredNodes } from '/@/utils/tb/nodeSchemas';
  import { validateSchema } from '/@/utils/tb/schema';
  import { cloneDraft, mergeNodeConfiguration } from '/@/utils/tb/ruleGraph';
  import { queueList } from '/@/api/tb/queue';
  let generation = 0;
  function onOpen(open: boolean) {
    if (!open) {
      generation++;
      clear();
      record.value = undefined;
    }
  }
  onBeforeUnmount(() => generation++);
  const advanced = ref(false);
  const outputUsage = ref<any[]>([]);
  const queueOptions = ref<{ label: string; value: string }[]>([]);
  const structured = computed(
    () => structuredNodes.has(formState.type.split('.').pop() || '') || !(ruleChainTypes as any)[formState.type],
  );
  const configurationSchema = computed(() =>
    completeNodeSchema(formState.type, {
      ...descriptor.value?.configurationDescriptor.nodeDefinition.defaultConfiguration,
      ...formState.configuration,
    }),
  );
  async function openAdvanced() {
    if (advanced.value) return;
    const current = generation;
    try {
      const result = await compRef.value?.getConfiguration();
      if (current !== generation) return;
      formState.configuration = formState.type.endsWith('.TbAiNode')
        ? result
        : mergeNodeConfiguration(formState.configuration, result);
      advanced.value = true;
    } catch {
      showMessage('请先修正当前配置中的必填项', 'error');
    }
  }
  const nodeTemplates = import.meta.glob('./nodeTpl/**/*.vue', { eager: true });

  const instance = getCurrentInstance();

  Object.keys(nodeTemplates).forEach((fileName) => {
    const comp = nodeTemplates[fileName] as any;
    if (instance && comp.default && comp.default.name) {
      instance.appContext.components[comp.default.name] = comp.default;
    }
  });

  const emit = defineEmits(['success', 'cancel', 'register']);

  const { t } = useI18n('tb');
  const { showMessage } = useMessage();
  const { meta } = unref(router.currentRoute);

  const compRef = ref<any>();
  const formRef = ref<FormInstance>();

  const chainType = ref<'CORE' | 'EDGE'>('CORE');
  const nodeId = ref('');
  const descriptor = ref<ComponentDescriptor>();
  const record = ref<RuleNode>();
  provide(
    'ruleNodeId',
    computed(() => (record.value?.id?.id?.startsWith('draft-') ? undefined : record.value?.id?.id)),
  );

  const getTitle = computed(() => ({
    icon: meta.icon || 'ant-design:book-outlined',
    value: record.value?.id?.id ? t('tb.ruleChain.node.editNode') : t('tb.ruleChain.node.addNode'),
  }));

  const singletonModeShow = computed(() => {
    return descriptor.value?.clusteringMode === 'USER_PREFERENCE';
  });

  const formState = reactive<RuleNode>({
    id: { entityType: EntityType.RULE_NODE, id: '' },
    ruleChainId: { entityType: EntityType.RULE_CHAIN, id: '' },
    name: '',
    debugSettings: undefined,
    singletonMode: false,
    type: descriptor.value?.clazz || '',
    configuration: descriptor.value?.configurationDescriptor.nodeDefinition.defaultConfiguration || {},
    configurationVersion: 0,
    additionalInfo: { description: '', layoutX: 0, layoutY: 0 },
  } as unknown as RuleNode);

  const [registerModal, { setModalProps, closeModal }] = useModalInner(async (data) => {
    const current = ++generation;
    setModalProps({ loading: true });
    clear();
    chainType.value = data.ruleChainType || 'CORE';
    advanced.value = false;
    outputUsage.value = [];
    descriptor.value = data.descriptor;
    record.value = cloneDraft(data.data || {});
    nodeId.value = data.nodeId || '';
    formState.ruleChainId = data.ruleChainId;
    Object.keys(record.value as any).forEach((key) => {
      formState[key] = cloneDraft(record.value?.[key]);
    });
    if (!record.value?.type) {
      formState.type = descriptor.value?.clazz || '';
      formState.configuration = cloneDraft(
        descriptor.value?.configurationDescriptor.nodeDefinition.defaultConfiguration || {},
      );
      formState.configurationVersion = descriptor.value?.configurationVersion || 0;
    }
    if (!record.value?.type) formState.singletonMode = descriptor.value?.clusteringMode === 'SINGLETON';
    formState.additionalInfo ||= { description: '', layoutX: 0, layoutY: 0 };
    try {
      const queues = await queueList({ pageSize: 100, page: 0 });
      if (current !== generation) return;
      queueOptions.value = queues.data.map((q) => ({
        label: q.name!,
        value: q.name!,
      }));
    } catch {
      queueOptions.value = formState.queueName ? [{ label: formState.queueName, value: formState.queueName }] : [];
    }

    if (formState.type.endsWith('.TbRuleChainOutputNode') && data.ruleChainId?.id) {
      try {
        const usages = await getRuleChainOutputLabelsUsage(data.ruleChainId.id);
        if (current === generation)
          outputUsage.value = usages.filter((u) => u.labels?.includes(record.value?.name || ''));
      } catch {
        if (current === generation) showMessage('输出标签使用方读取失败，请在保存前检查调用链', 'warning');
      }
    }
    if (current === generation) setModalProps({ loading: false });
  });

  function clear() {
    Object.keys(formState).forEach((key) => delete formState[key]);
    formState.id = { entityType: EntityType.RULE_NODE, id: '' };
    formState.ruleChainId = { entityType: EntityType.RULE_CHAIN, id: '' };
    formState.name = '';
    formState.debugSettings = undefined;
    formState.singletonMode = false;
    formState.type = descriptor.value?.clazz || '';
    formState.configuration = cloneDraft(
      descriptor.value?.configurationDescriptor.nodeDefinition.defaultConfiguration || {},
    );
    formState.additionalInfo = { description: '', layoutX: 0, layoutY: 0 };
  }

  async function handleSubmit() {
    const current = generation;
    try {
      setModalProps({ confirmLoading: true });
      await formRef.value?.validate();

      const configuration =
        structured.value || advanced.value
          ? cloneDraft(formState.configuration)
          : formState.type.endsWith('.TbAiNode')
            ? await compRef.value?.getConfiguration()
            : mergeNodeConfiguration(formState.configuration, await compRef.value?.getConfiguration());
      if (structured.value || advanced.value) {
        const errors = validateSchema(configuration, configurationSchema.value);
        if (errors.length) throw new Error(errors[0]);
      }

      if (current !== generation) return;
      const ruleNode = {
        ...cloneDraft(formState),
        configuration: configuration,
        id: record.value?.id,
        ruleChainId: formState.ruleChainId,
      };
      emit('success', { nodeId: nodeId.value, data: ruleNode });
      closeModal();
    } catch (error: any) {
      if (current !== generation) return;
      if (error && error.errorFields) {
        showMessage(t('common.validateError'));
      } else showMessage(error?.message || '节点配置无效', 'error');
    } finally {
      if (current === generation) setModalProps({ confirmLoading: false });
    }
  }

  function handleCancel() {
    generation++;
    const newNode = !record.value?.type;
    closeModal();
    if (newNode) emit('cancel', { nodeId: nodeId.value });
  }
</script>
