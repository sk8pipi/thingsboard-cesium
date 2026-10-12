<template>
  <BasicModal
    v-bind="$attrs"
    :showFooter="true"
    @register="registerModal"
    @ok="handleSubmit"
    @open-change="onOpen"
    @cancel="invalidate"
    width="40%"
  >
    <template #title>
      <Icon :icon="getTitle.icon" class="pr-1 m-1" />
      <span> {{ getTitle.value }} </span>
    </template>
    <BasicForm @register="registerForm">
      <template #debugMode="{ model, field }">
        <Checkbox v-model:checked="model[field]">{{ t('tb.ruleChain.form.debugMode') }}</Checkbox>
      </template>
    </BasicForm>
  </BasicModal>
</template>
<script lang="ts" setup name="ViewsTbRuleChainForm">
  import { ref, unref, computed, onBeforeUnmount } from 'vue';
  import { useI18n } from '/@/hooks/web/useI18n';
  import { useMessage } from '/@/hooks/web/useMessage';
  import { router } from '/@/router';
  import { Icon } from '/@/components/Icon';
  import { useUserStore } from '/@/store/modules/user';

  import { BasicForm, FormSchema, useForm } from '/@/components/Form';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { getRuleChainById, saveRuleChain, RuleChain } from '/@/api/tb/ruleChain';
  import { Checkbox } from 'ant-design-vue';

  let generation = 0;
  function invalidate() {
    generation++;
  }
  function onOpen(open: boolean) {
    if (!open) invalidate();
  }
  onBeforeUnmount(invalidate);
  const emit = defineEmits(['success', 'register']);

  const { t } = useI18n('tb');
  const userStore = useUserStore();
  const { showMessage } = useMessage();
  const { meta } = unref(router.currentRoute);
  const record = ref<RuleChain>({} as RuleChain);
  const getTitle = computed(() => ({
    icon: meta.icon || 'ant-design:book-outlined',
    value: record.value.id?.id ? t('tb.ruleChain.action.edit') : t('tb.ruleChain.action.add'),
  }));

  const inputFormSchemas: FormSchema[] = [
    { field: 'type', component: 'Input', defaultValue: 'CORE', show: false },
    { field: 'tenantId', component: 'Input', defaultValue: userStore.getUserInfo.tenantId, show: false },
    {
      label: t('tb.ruleChain.form.name'),
      field: 'name',
      component: 'Input',
      componentProps: {
        maxlength: 100,
        placeholder: t('tb.ruleChain.form.namePlaceholder'),
      },
      required: true,
    },
    {
      field: 'debugMode',
      component: 'Checkbox',
      defaultValue: false,
      slot: 'debugMode',
    },
    {
      label: t('tb.ruleChain.form.description'),
      field: 'additionalInfo.description',
      component: 'InputTextArea',
      componentProps: {
        maxlength: 500,
      },
    },
  ];

  const [registerForm, { resetFields, setFieldsValue, validate }] = useForm({
    labelWidth: 120,
    schemas: inputFormSchemas,
    baseColProps: { lg: 24, md: 24 },
  });

  const [registerModal, { setModalProps, closeModal }] = useModalInner(async (data) => {
    const current = ++generation;
    setModalProps({ loading: true, confirmLoading: false });
    record.value = { ...data } as RuleChain;
    try {
      await resetFields();
      if (current !== generation) return;
      if (data?.id?.id) {
        const res = await getRuleChainById(data.id.id);
        if (current !== generation) return;
        record.value = (res || {}) as RuleChain;
      }
      if (current !== generation) return;
      await setFieldsValue(record.value);
    } catch {
      if (current === generation) {
        showMessage('规则链读取失败，请重新打开', 'error');
        closeModal();
      }
    } finally {
      if (current === generation) setModalProps({ loading: false });
    }
  });

  async function handleSubmit() {
    const current = generation;
    try {
      const data = await validate();
      if (current !== generation) return;
      setModalProps({ confirmLoading: true });

      // console.log('submit', params, data, record);
      await saveRuleChain({
        ...record.value,
        ...data,
        id: record.value.id,
        additionalInfo: { ...record.value.additionalInfo, ...data.additionalInfo },
      });
      if (current !== generation) return;
      showMessage(record.value.id?.id ? t('tb.ruleChain.form.editSuccess') : t('tb.ruleChain.form.addSuccess'));
      closeModal();
      emit('success', data);
    } catch (error: any) {
      if (current !== generation) return;
      if (error && error.errorFields) {
        showMessage(t('common.validateError'));
      } else showMessage('规则链保存失败，请检查版本是否已变化', 'error');
    } finally {
      if (current === generation) setModalProps({ confirmLoading: false });
    }
  }
</script>
