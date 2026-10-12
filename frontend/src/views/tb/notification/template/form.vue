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
      <BasicForm :disabled="confirmLoading" @register="registerForm" v-show="currentStep == 0">
        <template #deliveryMethods>
          <div class="grid grid-cols-2 gap-2 w-full">
            <div class="border border-solid border-neutral-300 rounded-md py-3 px-4">
              <Switch v-model:checked="deliveryMethodEnable.WEB" size="small" />
              <span class="ml-4">{{ t('tb.notification.template.method.web') }}</span>
            </div>
            <div class="border border-solid border-neutral-300 rounded-md py-3 px-4">
              <Switch v-model:checked="deliveryMethodEnable.EMAIL" size="small" />
              <span class="ml-4">{{ t('tb.notification.template.method.email') }}</span>
            </div>
            <div class="border border-solid border-neutral-300 rounded-md py-3 px-4">
              <Switch v-model:checked="deliveryMethodEnable.SMS" size="small" />
              <span class="ml-4">{{ t('tb.notification.template.method.sms') }}</span>
            </div>
            <div class="border border-solid border-neutral-300 rounded-md py-3 px-4">
              <Switch v-model:checked="deliveryMethodEnable.SLACK" size="small" />
              <span class="ml-4">{{ t('tb.notification.template.method.slack') }}</span>
            </div>
            <div v-for="method in ['MICROSOFT_TEAMS', 'MOBILE_APP']" :key="method" class="border rounded-md py-3 px-4">
              <Switch v-model:checked="deliveryMethodEnable[method]" size="small" /><span class="ml-4">{{
                method
              }}</span>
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
        :initial="record.configuration?.deliveryMethodsTemplates?.MICROSOFT_TEAMS"
      />
      <Extended
        ref="mobileForm"
        v-if="deliveryMethodEnable.MOBILE_APP"
        v-show="stepItems.at(currentStep)?.title === 'MOBILE_APP'"
        method="MOBILE_APP"
        :initial="record.configuration?.deliveryMethodsTemplates?.MOBILE_APP"
      />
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
        <Icon icon="ant-design:check-outlined" />{{ t('tb.notification.common.ok') }}
      </a-button>
    </template>
  </BasicModal>
</template>
<script lang="ts" setup name="ViewsTbNotificationTemplateForm">
  import { Steps, Switch } from 'ant-design-vue';
  import { computed, ref, unref, nextTick, onBeforeUnmount } from 'vue';
  import { ManagementSession } from '/@/utils/tb/managementSession';
  import {
    NotificationTemplate,
    getNotificationTemplateById,
    saveNotificationTemplate,
  } from '/@/api/tb/notificationTemplate';
  import { BasicForm, FormSchema, useForm } from '/@/components/Form';
  import { Icon } from '/@/components/Icon';
  import { useUserStore } from '/@/store/modules/user';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { Authority } from '/@/enums/authorityEnum';
  import { NOTIFICATION_TYPE_OPTIONS, NotificationType } from '/@/enums/notificationEnum';
  import { useI18n } from '/@/hooks/web/useI18n';
  import { useMessage } from '/@/hooks/web/useMessage';
  import { router } from '/@/router';
  import { usePermission } from '/@/hooks/web/usePermission';
  import WEB from './deliveryMethod/web.vue';
  import SMS from './deliveryMethod/sms.vue';
  import EMAIL from './deliveryMethod/email.vue';
  import SLACK from './deliveryMethod/slack.vue';
  import Extended from './deliveryMethod/extended.vue';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { mergeDeliveryTemplates } from '/@/utils/tb/notificationChannels';

  const emit = defineEmits(['success', 'register']);
  const { hasPermission } = usePermission();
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
    record.value = {} as NotificationTemplate;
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
    void resetFields().catch(() => undefined);
    setModalProps({ loading: false });
  }
  onBeforeUnmount(() => onOpenChange(false));
  const currentStep = ref(0);
  const record = ref<NotificationTemplate>({} as NotificationTemplate);
  const getTitle = computed(() => ({
    icon: meta.icon || 'ant-design:book-outlined',
    value: record.value.id?.id ? t('tb.notification.template.action.edit') : t('tb.notification.template.action.add'),
  }));

  const tenantId = userStore.getUserInfo?.tenantId || { EntityType: 'TENANT', id: '' };

  const deliveryMethodEnable = ref({
    WEB: false,
    EMAIL: false,
    SMS: false,
    SLACK: false,
    MICROSOFT_TEAMS: false,
    MOBILE_APP: false,
  });
  const teamsForm = ref<any>(),
    mobileForm = ref<any>();

  const deliverMethodWebForm = ref<any>(null);
  const deliverMethodSMSForm = ref<any>(null);
  const deliverMethodEmailForm = ref<any>(null);
  const deliverMethodSlackForm = ref<any>(null);

  const stepItems = computed(() => {
    const items = Object.keys(deliveryMethodEnable.value)
      .filter((key) => deliveryMethodEnable.value[key] == true)
      .map((method) => {
        return { title: method };
      });
    items.unshift({ title: t('tb.notification.template.form.stepBasic') });
    if (items.length - 1 < currentStep.value) {
      currentStep.value = items.length - 1;
    }
    return items;
  });

  const notificationTypeOptions = computed(() => {
    if (hasPermission(Authority.SYS_ADMIN)) {
      return NOTIFICATION_TYPE_OPTIONS.filter(
        (item) =>
          item.value == NotificationType.GENERAL ||
          item.value == NotificationType.ENTITIES_LIMIT ||
          item.value == NotificationType.API_USAGE_LIMIT ||
          item.value == NotificationType.NEW_PLATFORM_VERSION ||
          item.value == NotificationType.RATE_LIMITS ||
          item.value == NotificationType.TASK_PROCESSING_FAILURE ||
          item.value == NotificationType.RESOURCES_SHORTAGE,
      );
    } else {
      return NOTIFICATION_TYPE_OPTIONS.filter(
        (item) =>
          item.value == NotificationType.GENERAL ||
          item.value == NotificationType.ALARM ||
          item.value == NotificationType.DEVICE_ACTIVITY ||
          item.value == NotificationType.ENTITY_ACTION ||
          item.value == NotificationType.ALARM_ASSIGNMENT ||
          item.value == NotificationType.ALARM_COMMENT ||
          item.value == NotificationType.RULE_NODE ||
          item.value == NotificationType.RULE_ENGINE_COMPONENT_LIFECYCLE_EVENT ||
          item.value == NotificationType.EDGE_CONNECTION ||
          item.value == NotificationType.EDGE_COMMUNICATION_FAILURE,
      );
    }
  });

  const inputFormSchemas: FormSchema[] = [
    { field: 'tenantId', component: 'Input', defaultValue: tenantId, show: false },
    {
      label: t('tb.notification.template.form.name'),
      field: 'name',
      component: 'Input',
      componentProps: {
        maxlength: 100,
      },
      required: true,
      colProps: { lg: 24, md: 24 },
    },
    {
      label: t('tb.notification.template.form.notificationType'),
      field: 'notificationType',
      component: 'Select',
      defaultValue: NotificationType.GENERAL,
      componentProps: {
        options: notificationTypeOptions,
        disabled: !!!record.value.id?.id,
      },
      required: true,
      colProps: { lg: 24, md: 24 },
    },
    {
      label: t('tb.notification.template.form.deliveryMethods'),
      subLabel: t('tb.notification.template.form.atLeastOne'),
      field: 'deliveryMethods',
      component: 'Input',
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
              reject(t('tb.notification.template.form.selectOneDeliveryMethod'));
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
        WEB: !data?.id?.id,
        EMAIL: false,
        SMS: false,
        SLACK: false,
        MICROSOFT_TEAMS: false,
        MOBILE_APP: false,
      };
      record.value = { ...data } as NotificationTemplate;
      await session.wait(resetFields(), ticket);
      if (data?.id?.id) {
        const res = await session.wait(getNotificationTemplateById(data.id.id), ticket);
        record.value = (res || {}) as NotificationTemplate;
      }

      if (record.value?.configuration?.deliveryMethodsTemplates) {
        const deliveryMethodsTemplates = record.value?.configuration?.deliveryMethodsTemplates;
        (
          Object.keys(deliveryMethodsTemplates).filter((key) => deliveryMethodsTemplates[key].enabled == true) || [
            'WEB',
          ]
        ).forEach((key) => {
          deliveryMethodEnable.value[key] = true;
        });
      }
      await session.wait(nextTick(), ticket);
      {
        if (!session.active(ticket)) return;
        teamsForm.value?.setFieldsValue(record.value?.configuration?.deliveryMethodsTemplates?.MICROSOFT_TEAMS || {});
        mobileForm.value?.setFieldsValue(record.value?.configuration?.deliveryMethodsTemplates?.MOBILE_APP || {});
        if (deliverMethodWebForm.value != null) {
          deliverMethodWebForm.value.setFieldsValue(record.value?.configuration?.deliveryMethodsTemplates?.WEB || {});
        }
        if (deliverMethodSMSForm.value != null) {
          deliverMethodSMSForm.value.setFieldsValue(record.value?.configuration?.deliveryMethodsTemplates?.SMS || {});
        }
        if (deliverMethodEmailForm.value != null) {
          deliverMethodEmailForm.value.setFieldsValue(
            record.value?.configuration?.deliveryMethodsTemplates?.EMAIL || {},
          );
        }
        if (deliverMethodSlackForm.value != null) {
          deliverMethodSlackForm.value.setFieldsValue(
            record.value?.configuration?.deliveryMethodsTemplates?.SLACK || {},
          );
        }
      }
      await session.wait(setFieldsValue(record.value), ticket);
      await session.wait(
        updateSchema([
          {
            field: 'notificationType',
            componentProps: {
              disabled: !!record.value.id?.id,
            },
          },
        ]),
        ticket,
      );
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

  async function handleSubmit() {
    if (confirmLoading.value || initializationFailed.value) return;
    const ticket = session.current();
    confirmLoading.value = true;
    try {
      let data = await session.wait(validate(), ticket);
      data = { ...cloneDraft(record.value), ...data };
      data.configuration = { ...cloneDraft(record.value.configuration || {}), deliveryMethodsTemplates: {} };
      if (deliverMethodWebForm.value != null) {
        data.configuration.deliveryMethodsTemplates.WEB = await session.wait(
          deliverMethodWebForm.value.validate(),
          ticket,
        );
      }
      if (deliverMethodSMSForm.value != null) {
        data.configuration.deliveryMethodsTemplates.SMS = await session.wait(
          deliverMethodSMSForm.value.validate(),
          ticket,
        );
      }
      if (deliverMethodEmailForm.value != null) {
        data.configuration.deliveryMethodsTemplates.EMAIL = await session.wait(
          deliverMethodEmailForm.value.validate(),
          ticket,
        );
      }
      if (deliverMethodSlackForm.value != null) {
        data.configuration.deliveryMethodsTemplates.SLACK = await session.wait(
          deliverMethodSlackForm.value.validate(),
          ticket,
        );
      }
      if (teamsForm.value)
        data.configuration.deliveryMethodsTemplates.MICROSOFT_TEAMS = await session.wait(
          teamsForm.value.validate(),
          ticket,
        );
      if (mobileForm.value)
        data.configuration.deliveryMethodsTemplates.MOBILE_APP = await session.wait(
          mobileForm.value.validate(),
          ticket,
        );
      data.configuration.deliveryMethodsTemplates = mergeDeliveryTemplates(
        record.value.configuration?.deliveryMethodsTemplates,
        deliveryMethodEnable.value,
        data.configuration.deliveryMethodsTemplates,
      );
      confirmLoading.value = true;

      const res = await session.wait(saveNotificationTemplate({ ...data, id: record.value.id }), ticket);
      showMessage(
        record.value.id?.id
          ? t('tb.notification.template.form.saveSuccessEdit')
          : t('tb.notification.template.form.saveSuccessAdd'),
      );
      closeModal();
      emit('success', data);
    } catch (error: any) {
      if (!session.active(ticket)) return;
      if (error && error.errorFields) {
        showMessage(t('common.validateError'));
      }
      showMessage(error?.errorFields ? t('common.validateError') : '通知模板保存失败，请检查字段、权限和版本');
    } finally {
      if (session.active(ticket)) confirmLoading.value = false;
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
      if (session.active(ticket)) currentStep.value = step + 1;
    } catch (error: any) {
      if (!session.active(ticket)) return;
      if (error && error.errorFields) {
        showMessage(t('common.validateError'));
      }
      showMessage('请检查当前通知通道的必填配置');
    } finally {
      if (session.active(ticket)) confirmLoading.value = false;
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
    if ('WEB' == deliveryMethod) {
      return t('tb.notification.template.method.web');
    } else if ('EMAIL' == deliveryMethod) {
      return t('tb.notification.template.method.email');
    } else if ('SMS' == deliveryMethod) {
      return t('tb.notification.template.method.sms');
    } else if ('SLACK' == deliveryMethod) {
      return t('tb.notification.template.method.slack');
    } else {
      return deliveryMethod;
    }
  }
</script>
