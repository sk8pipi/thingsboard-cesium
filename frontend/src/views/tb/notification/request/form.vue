<template>
  <BasicModal
    v-bind="$attrs"
    :showFooter="true"
    :closable="!confirmLoading"
    :mask-closable="false"
    :keyboard="!confirmLoading"
    @open-change="onOpenChange"
    @register="registerModal"
    width="50%"
  >
    <template #title>
      <Icon :icon="getTitle.icon" class="pr-1 m-1" />
      <span> {{ getTitle.value }} </span>
      <Steps size="small" :current="currentStep" style="margin-top: 12px">
        <Steps.Step v-for="(step, index) in stepItems" :key="index" :title="getDeliveryMethodLabel(step.title)" />
      </Steps>
    </template>
    <div :inert="confirmLoading" :class="{ 'pointer-events-none': confirmLoading }">
      <BasicForm
        :disabled="confirmLoading"
        @register="registerForm"
        v-show="stepItems.at(currentStep)?.title == 'COMPOSE'"
      >
        <template #uesTemplate="{ model, field }">
          <div class="w-full flex">
            <Radio.Group
              v-model:value="model[field]"
              button-style="solid"
              style="margin: 1px auto"
              @change="handleUesTemplateChange"
            >
              <Radio.Button value="false">{{ t('tb.notification.request.form.startScratch') }}</Radio.Button>
              <Radio.Button value="true">{{ t('tb.notification.request.form.useTemplate') }}</Radio.Button>
            </Radio.Group>
          </div>
        </template>
        <template #templateId="{ model, field }">
          <Select
            v-model:value="model[field]"
            :placeholder="t('tb.notification.request.form.selectNotificationTemplate')"
          >
            <Select.Option v-for="(option, index) in templateOptions" :key="index" :value="option.value">
              {{ option.label }}
              <Tag v-for="(method, index) in option.deliveryMethods" :key="index">
                {{ method }}
              </Tag>
            </Select.Option>
          </Select>
        </template>
        <template #deliveryMethods>
          <div class="grid grid-cols-2 gap-2 w-full">
            <div class="border border-solid border-neutral-300 rounded-md py-3 px-4">
              <Switch v-model:checked="deliveryMethodEnable.WEB" size="small" />
              <span class="ml-4">Web</span>
            </div>
            <div class="border border-solid border-neutral-300 rounded-md py-3 px-4">
              <Switch v-model:checked="deliveryMethodEnable.EMAIL" size="small" />
              <span class="ml-4">Email</span>
            </div>
            <div class="border border-solid border-neutral-300 rounded-md py-3 px-4">
              <Switch v-model:checked="deliveryMethodEnable.SMS" size="small" />
              <span class="ml-4">{{ t('tb.notification.template.method.sms') }}</span>
            </div>
            <div class="border border-solid border-neutral-300 rounded-md py-3 px-4">
              <Switch
                v-model:checked="deliveryMethodEnable.SLACK"
                size="small"
                :disabled="!deliveryMethodEnable.SLACK && !availableMethods.includes('SLACK')"
              />
              <span class="ml-4">Slack</span>
            </div>
            <div v-for="method in ['MICROSOFT_TEAMS', 'MOBILE_APP']" :key="method" class="border rounded-md py-3 px-4">
              <Switch
                v-model:checked="deliveryMethodEnable[method]"
                size="small"
                :disabled="!deliveryMethodEnable[method] && !availableMethods.includes(method)"
              /><span class="ml-4">{{ method }}</span>
            </div>
          </div>
        </template>
      </BasicForm>
      <WEB
        ref="deliverMethodWebForm"
        v-if="deliveryMethodEnable.WEB"
        v-show="stepItems.at(currentStep)?.title == 'WEB'"
      />
      <SMS
        ref="deliverMethodSMSForm"
        v-if="deliveryMethodEnable.SMS"
        v-show="stepItems.at(currentStep)?.title == 'SMS'"
      />
      <EMAIL
        ref="deliverMethodEmailForm"
        v-if="deliveryMethodEnable.EMAIL"
        v-show="stepItems.at(currentStep)?.title == 'EMAIL'"
      />
      <SLACK
        ref="deliverMethodSlackForm"
        v-if="deliveryMethodEnable.SLACK"
        v-show="stepItems.at(currentStep)?.title == 'SLACK'"
      />
      <Extended
        ref="teamsForm"
        v-if="deliveryMethodEnable.MICROSOFT_TEAMS"
        v-show="stepItems.at(currentStep)?.title === 'MICROSOFT_TEAMS'"
        method="MICROSOFT_TEAMS"
        :initial="record.template?.configuration?.deliveryMethodsTemplates?.MICROSOFT_TEAMS"
      />
      <Extended
        ref="mobileForm"
        v-if="deliveryMethodEnable.MOBILE_APP"
        v-show="stepItems.at(currentStep)?.title === 'MOBILE_APP'"
        method="MOBILE_APP"
        :initial="record.template?.configuration?.deliveryMethodsTemplates?.MOBILE_APP"
      />
      <Review ref="previewRef" v-show="stepItems.at(currentStep)?.title == 'PREVIEW'" />
    </div>
    <template #footer>
      <a-button :disabled="confirmLoading" v-if="currentStep > 0" @click="prev" style="float: left">
        <Icon icon="ant-design:left-outlined" />{{ t('tb.notification.common.prev') }}
      </a-button>
      <a-button :disabled="confirmLoading" @click="close">
        <Icon icon="ant-design:close-outlined" />{{ t('tb.notification.common.cancel') }}
      </a-button>
      <a-button
        :disabled="initializationFailed"
        :loading="confirmLoading"
        v-if="currentStep < stepItems.length - 1"
        type="primary"
        @click="next"
      >
        <Icon icon="ant-design:right-outlined" />{{ t('tb.notification.common.next') }}
      </a-button>
      <a-button
        :disabled="initializationFailed"
        :loading="confirmLoading"
        v-if="currentStep == stepItems.length - 1"
        type="primary"
        @click="handleSubmit"
      >
        <Icon icon="ant-design:send-outlined" />{{ t('tb.notification.action.send') }}
      </a-button>
    </template>
  </BasicModal>
</template>
<script lang="ts" setup name="ViewsTbNotificationRequestForm">
  import { Radio, Select, Steps, Switch, Tag } from 'ant-design-vue';
  import { isArray, isEmpty } from 'lodash-es';
  import { computed, nextTick, ref, unref, onBeforeUnmount } from 'vue';
  import { ManagementSession } from '/@/utils/tb/managementSession';
  import EMAIL from '../template/deliveryMethod/email.vue';
  import SLACK from '../template/deliveryMethod/slack.vue';
  import SMS from '../template/deliveryMethod/sms.vue';
  import WEB from '../template/deliveryMethod/web.vue';
  import Extended from '../template/deliveryMethod/extended.vue';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { mergeDeliveryTemplates } from '/@/utils/tb/notificationChannels';
  import Review from './review.vue';
  import {
    NotificationRequest,
    createNotificationRequest,
    getNotificationRequestById,
    getNotificationRequestPreview,
    getDeliveryMethods,
  } from '/@/api/tb/notification';
  import { notificationTargetList } from '/@/api/tb/notificationTarget';
  import { notificationTemplateList } from '/@/api/tb/notificationTemplate';
  import { BasicForm, FormSchema, useForm } from '/@/components/Form';
  import { Icon } from '/@/components/Icon';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { NotificationType } from '/@/enums/notificationEnum';
  import { useI18n } from '/@/hooks/web/useI18n';
  import { useMessage } from '/@/hooks/web/useMessage';
  import { router } from '/@/router';
  import { useUserStore } from '/@/store/modules/user';
  import { buildUUID } from '/@/utils/uuid';
  import { EntityType } from '/@/enums/entityTypeEnum';

  const emit = defineEmits(['success', 'register']);
  const { t } = useI18n('tb');
  const userStore = useUserStore();
  const { showMessage } = useMessage();
  const { meta } = unref(router.currentRoute);
  const confirmLoading = ref(false);
  const initializationFailed = ref(false);
  const session = new ManagementSession();
  function onOpenChange(open: boolean) {
    if (open) return;
    session.next();
    record.value = {} as NotificationRequest;
    confirmLoading.value = false;
    initializationFailed.value = false;
    currentStep.value = 0;
    deliveryMethodEnable.value = {
      WEB: false,
      EMAIL: false,
      SMS: false,
      SLACK: false,
      MICROSOFT_TEAMS: false,
      MOBILE_APP: false,
    };
    previewRef.value?.setValue({});
    templateOptions.value = [];
    availableMethods.value = [];
    void resetFields().catch(() => undefined);
    setModalProps({ loading: false });
  }
  onBeforeUnmount(() => onOpenChange(false));
  const currentStep = ref(0);
  const record = ref<NotificationRequest>({} as NotificationRequest);
  const getTitle = computed(() => ({
    icon: meta.icon || 'ant-design:book-outlined',
    value: record.value.id?.id
      ? t('tb.notification.request.form.resendTitle')
      : t('tb.notification.request.form.title'),
  }));

  const templateOptions = ref<Array<any>>([]);

  const deliveryMethodEnable = ref({
    WEB: false,
    EMAIL: false,
    SMS: false,
    SLACK: false,
    MICROSOFT_TEAMS: false,
    MOBILE_APP: false,
  });
  const teamsForm = ref<any>(),
    mobileForm = ref<any>(),
    availableMethods = ref<string[]>([]);

  const deliverMethodWebForm = ref<any>(null);
  const deliverMethodSMSForm = ref<any>(null);
  const deliverMethodEmailForm = ref<any>(null);
  const deliverMethodSlackForm = ref<any>(null);
  const previewRef = ref<any>(null);

  const stepItems = computed(() => {
    const items = Object.keys(deliveryMethodEnable.value)
      .filter((key) => deliveryMethodEnable.value[key] == true)
      .map((method) => {
        return { title: method };
      });
    items.unshift({ title: 'COMPOSE' });
    items.push({ title: 'PREVIEW' });
    if (items.length - 1 < currentStep.value) {
      currentStep.value = items.length - 1;
    }
    return items;
  });

  const inputFormSchemas: FormSchema[] = [
    { field: 'tenantId', component: 'Input', defaultValue: userStore.getUserInfo?.tenantId, show: false },
    {
      field: 'uesTemplate',
      component: 'RadioButtonGroup',
      defaultValue: 'false',
      slot: 'uesTemplate',
      colProps: { lg: 24, md: 24 },
    },
    {
      field: 'templateId.entityType',
      component: 'Input',
      defaultValue: EntityType.NOTIFICATION_TEMPLATE,
      ifShow: false,
    },
    {
      label: t('tb.notification.request.form.notificationTemplate'),
      field: 'templateId.id',
      component: 'Select',
      componentProps: {
        placeholder: t('tb.notification.request.form.selectNotificationTemplate'),
      },
      slot: 'templateId',
      ifShow: false,
      required: true,
      colProps: { lg: 24, md: 24 },
    },
    {
      label: t('tb.notification.request.form.recipientGroup'),
      field: 'targets',
      component: 'Select',
      componentProps: {
        mode: 'multiple',
        immediate: true,
        resultField: 'data',
        placeholder: t('tb.notification.request.form.selectRecipientGroup'),
        params: { pageSize: 50, page: 0, sortProperty: 'name', sortOrder: 'ASC' },
        mapFn: (item) => {
          return { label: item.name, value: item.id.id };
        },
        api: (arg: any) => notificationTargetList(arg, NotificationType.GENERAL),
      },
      required: true,
      colProps: { lg: 24, md: 24 },
    },
    {
      label: t('tb.notification.request.form.deliveryMethods'),
      subLabel: t('tb.notification.request.form.selectAtLeastOne'),
      field: 'deliveryMethods',
      component: 'Input',
      ifShow: false,
      slot: 'deliveryMethods',
      colProps: { lg: 24, md: 24 },
      rules: [
        {
          validator(_rule) {
            return new Promise((resolve, reject) => {
              if (
                Object.keys(deliveryMethodEnable.value).filter((key) => deliveryMethodEnable.value[key] == true)
                  .length > 0
              ) {
                return resolve();
              }
              reject(t('tb.notification.request.form.selectAtLeastOne'));
            });
          },
          trigger: ['change', 'blur'],
        },
      ],
    },
  ];

  const [registerForm, { resetFields, setFieldsValue, updateSchema, getFieldsValue, validate }] = useForm({
    layout: 'vertical',
    schemas: inputFormSchemas,
    baseColProps: { lg: 12, md: 24 },
  });

  const [registerModal, { setModalProps, closeModal }] = useModalInner(async (data) => {
    const ticket = session.next();
    confirmLoading.value = true;
    initializationFailed.value = true;
    setModalProps({ loading: true });
    try {
      currentStep.value = 0;
      deliveryMethodEnable.value = {
        WEB: false,
        EMAIL: false,
        SMS: false,
        SLACK: false,
        MICROSOFT_TEAMS: false,
        MOBILE_APP: false,
      };
      availableMethods.value = await session.wait(getDeliveryMethods(), ticket);
      record.value = { ...data } as NotificationRequest;
      await session.wait(resetFields(), ticket);
      if (data?.id?.id) {
        const res = await session.wait(getNotificationRequestById(data.id.id), ticket);
        record.value = (res || {}) as NotificationRequest;
      }
      await session.wait(fetchTemplateList(ticket), ticket);

      if (isEmpty(record.value?.templateId?.id)) {
        await session.wait(handleUesTemplateChange({ target: { value: 'false' } }, true), ticket);
        record.value.uesTemplate = 'false';
        if (record.value?.template?.configuration?.deliveryMethodsTemplates) {
          const deliveryMethodsTemplates = record.value?.template?.configuration?.deliveryMethodsTemplates;
          (
            Object.keys(deliveryMethodsTemplates).filter((key) => deliveryMethodsTemplates[key].enabled == true) || [
              'WEB',
            ]
          ).forEach((key) => {
            deliveryMethodEnable.value[key] = true;
          });
        }
      } else {
        await session.wait(handleUesTemplateChange({ target: { value: 'true' } }, true), ticket);
        record.value.uesTemplate = 'true';
      }

      await session.wait(nextTick(), ticket);
      {
        if (!session.active(ticket)) return;
        if (deliverMethodWebForm.value != null) {
          deliverMethodWebForm.value.setFieldsValue(
            record.value?.template?.configuration?.deliveryMethodsTemplates?.WEB || {},
          );
        }
        if (deliverMethodSMSForm.value != null) {
          deliverMethodSMSForm.value.setFieldsValue(
            record.value?.template?.configuration?.deliveryMethodsTemplates?.SMS || {},
          );
        }
        if (deliverMethodEmailForm.value != null) {
          deliverMethodEmailForm.value.setFieldsValue(
            record.value?.template?.configuration?.deliveryMethodsTemplates?.EMAIL || {},
          );
        }
        if (deliverMethodSlackForm.value != null) {
          deliverMethodSlackForm.value.setFieldsValue(
            record.value?.template?.configuration?.deliveryMethodsTemplates?.SLACK || {},
          );
        }
      }
      await session.wait(setFieldsValue(record.value), ticket);
      initializationFailed.value = false;
    } catch {
      if (session.active(ticket)) showMessage('通知配置加载失败，请关闭后重试');
    } finally {
      if (session.active(ticket)) {
        setModalProps({ loading: false });
        confirmLoading.value = false;
      }
    }
  });

  async function validateAndData(ticket = session.current()) {
    try {
      let data = await session.wait(validate(), ticket);
      data = {
        ...cloneDraft(record.value),
        ...data,
        additionalConfig: { ...cloneDraft(record.value.additionalConfig || {}), ...data.additionalConfig },
      };

      if (data.uesTemplate !== 'true') {
        data.templateId = null;
        data.template = {
          ...cloneDraft(record.value.template || {}),
          name: buildUUID(),
          notificationType: NotificationType.GENERAL,
          configuration: { ...cloneDraft(record.value.template?.configuration || {}), deliveryMethodsTemplates: {} },
        };
        if (deliverMethodWebForm.value != null) {
          data.template.configuration.deliveryMethodsTemplates.WEB = await session.wait(
            deliverMethodWebForm.value.validate(),
            ticket,
          );
        }
        if (deliverMethodSMSForm.value != null) {
          data.template.configuration.deliveryMethodsTemplates.SMS = await session.wait(
            deliverMethodSMSForm.value.validate(),
            ticket,
          );
        }
        if (deliverMethodEmailForm.value != null) {
          data.template.configuration.deliveryMethodsTemplates.EMAIL = await session.wait(
            deliverMethodEmailForm.value.validate(),
            ticket,
          );
        }
        if (deliverMethodSlackForm.value != null) {
          data.template.configuration.deliveryMethodsTemplates.SLACK = await session.wait(
            deliverMethodSlackForm.value.validate(),
            ticket,
          );
        }
        if (teamsForm.value)
          data.template.configuration.deliveryMethodsTemplates.MICROSOFT_TEAMS = await session.wait(
            teamsForm.value.validate(),
            ticket,
          );
        if (mobileForm.value)
          data.template.configuration.deliveryMethodsTemplates.MOBILE_APP = await session.wait(
            mobileForm.value.validate(),
            ticket,
          );
        data.template.configuration.deliveryMethodsTemplates = mergeDeliveryTemplates(
          record.value.template?.configuration?.deliveryMethodsTemplates,
          deliveryMethodEnable.value,
          data.template.configuration.deliveryMethodsTemplates,
        );
        for (const [method, template] of Object.entries(data.template.configuration.deliveryMethodsTemplates)) {
          if ((template as any).enabled && !availableMethods.value.includes(method))
            throw new Error('所选通道当前不可用，请先配置通知提供商');
        }
      } else {
        data.template = null;
      }
      if (!isEmpty(data.targets) && !isArray(data.targets)) {
        data.targets = data.targets.split(',');
      }
      return data;
    } catch (error: any) {
      if (session.active(ticket) && error?.errorFields) showMessage(t('common.validateError'));
      throw error;
    }
  }

  async function handleSubmit() {
    if (confirmLoading.value || initializationFailed.value) return;
    const ticket = session.current();
    confirmLoading.value = true;
    try {
      let data = await session.wait(validateAndData(ticket), ticket);
      setModalProps({ loading: true });
      confirmLoading.value = true;

      const res = await session.wait(createNotificationRequest({ ...data, id: null }), ticket);
      showMessage(t('tb.notification.request.form.sendSuccess'));
      closeModal();
      emit('success', data);
    } catch (error: any) {
      if (!session.active(ticket)) return;
      if (error && error.errorFields) {
        showMessage(t('common.validateError'));
      }
      showMessage('通知请求失败，请检查收件者、通道和权限');
    } finally {
      if (!session.active(ticket)) return;
      confirmLoading.value = false;
      setModalProps({ loading: false });
    }
  }

  async function next() {
    if (confirmLoading.value || initializationFailed.value) return;
    const ticket = session.current();
    confirmLoading.value = true;
    const step = currentStep.value;
    const method = stepItems.value.at(step)?.title;
    try {
      if (step == 0) {
        await session.wait(validate(), ticket);
      }
      if (method == 'WEB') {
        await session.wait(deliverMethodWebForm.value.validate(), ticket);
      }
      if (method == 'SMS') {
        await session.wait(deliverMethodSMSForm.value.validate(), ticket);
      }
      if (method == 'EMAIL') {
        await session.wait(deliverMethodEmailForm.value.validate(), ticket);
      }
      if (method == 'SLACK') {
        await session.wait(deliverMethodSlackForm.value.validate(), ticket);
      }
      if (method === 'MICROSOFT_TEAMS') await session.wait(teamsForm.value.validate(), ticket);
      if (method === 'MOBILE_APP') await session.wait(mobileForm.value.validate(), ticket);
      if (stepItems.value.at(step + 1)?.title == 'PREVIEW') {
        const data = await session.wait(validateAndData(ticket), ticket);
        if (data) {
          await session.wait(preview(data, ticket), ticket);
        }
      }
      if (session.active(ticket)) currentStep.value = step + 1;
    } catch (error: any) {
      if (!session.active(ticket)) return;
      if (error && error.errorFields) {
        showMessage(t('common.validateError'));
      }
      showMessage('请检查当前步骤的配置及可用通知通道');
    } finally {
      if (session.active(ticket)) {
        confirmLoading.value = false;
        setModalProps({ loading: false });
      }
    }
  }

  function prev() {
    if (confirmLoading.value) return;
    currentStep.value = currentStep.value - 1;
  }

  function close() {
    if (confirmLoading.value) return;
    closeModal();
  }

  function getDeliveryMethodLabel(deliveryMethod: string) {
    if ('WEB' == deliveryMethod) return t('tb.notification.template.method.web');
    if ('EMAIL' == deliveryMethod) return t('tb.notification.template.method.email');
    if ('SMS' == deliveryMethod) return t('tb.notification.template.method.sms');
    if ('SLACK' == deliveryMethod) return t('tb.notification.template.method.slack');
    if ('COMPOSE' == deliveryMethod) return t('tb.notification.request.form.composeStep');
    if ('PREVIEW' == deliveryMethod) return t('tb.notification.request.form.previewStep');
    return deliveryMethod;
  }

  async function handleUesTemplateChange(event: any, initializing = false) {
    if (confirmLoading.value && !initializing) return;
    const ticket = session.current();
    const uesTemplate = event.target.value;
    if (uesTemplate === 'false') await session.wait(setFieldsValue({ ...getFieldsValue(), templateId: null }), ticket);
    await session.wait(
      updateSchema([
        {
          field: 'templateId.id',
          ifShow: uesTemplate == 'true',
        },
        {
          field: 'templateId.entityType',
          show: false,
          ifShow: uesTemplate == 'true',
        },
        {
          field: 'deliveryMethods',
          ifShow: uesTemplate == 'false',
        },
      ]),
      ticket,
    );
  }

  async function fetchTemplateList(ticket = session.current()) {
    const templateListResult = await notificationTemplateList(
      { pageSize: 50, page: 0, sortProperty: 'name', sortOrder: 'ASC' },
      NotificationType.GENERAL,
    );
    if (!session.active(ticket)) return;
    templateOptions.value = templateListResult.data.map((item) => {
      return {
        value: item.id.id,
        label: item.name,
        deliveryMethods: Object.keys(item.configuration.deliveryMethodsTemplates as any),
      };
    });
  }

  async function preview(data: Recordable, ticket = session.current()) {
    setModalProps({ loading: true });
    const previewData = await session.wait(getNotificationRequestPreview(data), ticket);
    previewRef.value?.setValue(previewData);
  }
</script>
