<template>
  <BasicModal
    v-bind="$attrs"
    :showFooter="true"
    :closable="!busy"
    :mask-closable="false"
    :keyboard="!busy"
    @open-change="onOpenChange"
    @register="registerModal"
    @ok="handleSubmit"
    width="50%"
  >
    <template #title>
      <Icon :icon="getTitle.icon" class="pr-1 m-1" />
      <span> {{ getTitle.value }} </span>
    </template>
    <div :inert="busy" :class="{ 'pointer-events-none': busy }">
      <BasicForm :disabled="busy" @register="registerForm">
        <template #configurationType="{ model, field }">
          <Radio.Group
            v-model:value="model[field]"
            style="width: 100%"
            @change="changeRecipientType($event.target.value)"
          >
            <div class="grid grid-cols-2 gap-2 w-full">
              <template v-for="item in NOTIFICATION_RECIPIENT_TYPE_OPTIONS" :key="`${item.value}`">
                <div class="border border-solid border-neutral-300 rounded-md py-3 px-4">
                  <Radio :value="item.value">
                    {{ item.label }}
                  </Radio>
                </div>
              </template>
            </div>
          </Radio.Group>
        </template>
        <template #tenantEnable="{ model, field }">
          <div class="w-full flex">
            <Radio.Group
              v-model:value="model[field]"
              button-style="solid"
              style="margin: 1px auto"
              @change="handleTenantEnableChange"
            >
              <Radio.Button value="tenant">{{ t('tb.notification.recipient.form.tenant') }}</Radio.Button>
              <Radio.Button value="tenantProfile">{{ t('tb.notification.recipient.form.tenantProfile') }}</Radio.Button>
            </Radio.Group>
          </div>
        </template>
      </BasicForm>
      <template v-if="extra.type !== 'PLATFORM_USERS'">
        <SchemaFields :value="extra" :schema="extraSchema" :disabled="busy" />
        <template v-if="extra.type === 'SLACK'">
          <a-button :disabled="busy" :loading="conversationLoading" @click="loadConversations"
            >加载已保存 Bot Token 的会话</a-button
          >
          <Select
            :value="extra.conversation?.id"
            :options="conversations.map((c) => ({ value: c.id, label: c.name }))"
            style="width: 100%"
            class="my-3"
            @change="chooseConversation(String($event))"
          />
        </template>
      </template>
    </div>
  </BasicModal>
</template>
<script lang="ts" setup name="ViewsTbRecipientForm">
  import { ref, unref, computed, onBeforeUnmount } from 'vue';
  import { ManagementSession } from '/@/utils/tb/managementSession';
  import { useI18n } from '/@/hooks/web/useI18n';
  import { useMessage } from '/@/hooks/web/useMessage';
  import { router } from '/@/router';
  import { Icon } from '/@/components/Icon';
  import { useUserStore } from '/@/store/modules/user';
  import { Radio, Select } from 'ant-design-vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { validateSchema, type Schema } from '/@/utils/tb/schema';
  import { slackConversations } from '/@/api/tb/notification';

  import { BasicForm, FormSchema, useForm } from '/@/components/Form';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { NotificationTarget, getNotificationTargetById, saveNotificationTarget } from '/@/api/tb/notificationTarget';
  import {
    NotificationRecipientType,
    NotificationRecipientUsersFilter,
    NOTIFICATION_RECIPIENT_TYPE_OPTIONS,
    NOTIFICATION_RECIPIENT_USER_FILTER_OPTIONS,
  } from '/@/enums/notificationEnum';
  import { Authority } from '/@/enums/authorityEnum';
  import { tenantList } from '/@/api/tb/tenant';
  import { tenantProfileInfoList } from '/@/api/tb/tenantProfile';
  import { isArray, isEmpty } from 'lodash-es';
  import { customerList } from '/@/api/tb/customer';
  import { userList } from '/@/api/tb/user';
  import { usePermission } from '/@/hooks/web/usePermission';

  const emit = defineEmits(['success', 'register']);

  const { hasPermission } = usePermission();
  const { t } = useI18n('tb');
  const userStore = useUserStore();
  const { showMessage } = useMessage();
  const { meta } = unref(router.currentRoute);
  const record = ref<NotificationTarget>({} as NotificationTarget);
  const extra = ref<any>({ type: 'PLATFORM_USERS' }),
    conversations = ref<any[]>([]),
    conversationLoading = ref(false);
  let conversationQuery = 0;
  const initializationFailed = ref(false);
  const busy = ref(false),
    session = new ManagementSession();
  function onOpenChange(open: boolean) {
    if (open) return;
    session.next();
    conversationQuery++;
    conversations.value = [];
    conversationLoading.value = false;
    record.value = {} as NotificationTarget;
    extra.value = { type: 'PLATFORM_USERS' };
    busy.value = false;
    initializationFailed.value = false;
    void resetFields().catch(() => undefined);
    setModalProps({ loading: false, confirmLoading: false, cancelButtonProps: { disabled: false } });
  }
  onBeforeUnmount(() => onOpenChange(false));
  const extraSchema = computed<Schema>(
    () =>
      (extra.value.type === 'SLACK'
        ? {
            conversationType: {
              label: '会话类型',
              options: ['DIRECT', 'PUBLIC_CHANNEL', 'PRIVATE_CHANNEL'],
              required: true,
            },
            conversation: {
              label: '会话',
              kind: 'object',
              required: true,
              fields: {
                type: { label: '类型', options: ['DIRECT', 'PUBLIC_CHANNEL', 'PRIVATE_CHANNEL'], required: true },
                id: { label: '会话 ID', required: true },
                name: { label: '会话名称', required: true },
              },
            },
          }
        : {
            webhookUrl: { label: 'Teams Webhook URL', kind: 'secret', required: true },
            channelName: { label: '频道名称', required: true },
            useOldApi: { label: '使用旧版 Teams Webhook API', kind: 'boolean' },
          }) as Schema,
  );
  const getTitle = computed(() => ({
    icon: meta.icon || 'ant-design:book-outlined',
    value: record.value.id?.id ? t('tb.notification.recipient.action.edit') : t('tb.notification.recipient.action.add'),
  }));
  const tenantId = userStore.getUserInfo?.tenantId || { EntityType: 'TENANT', id: '' };

  const usersFilterOptions = computed(() => {
    if (hasPermission(Authority.SYS_ADMIN)) {
      return NOTIFICATION_RECIPIENT_USER_FILTER_OPTIONS.filter((item) => {
        return (
          item.value == NotificationRecipientUsersFilter.ALL_USERS ||
          item.value == NotificationRecipientUsersFilter.TENANT_ADMINISTRATORS ||
          item.value == NotificationRecipientUsersFilter.AFFECTED_TENANT_ADMINISTRATORS ||
          item.value == NotificationRecipientUsersFilter.SYSTEM_ADMINISTRATORS
        );
      });
    } else {
      return NOTIFICATION_RECIPIENT_USER_FILTER_OPTIONS.filter((item) => {
        return (
          item.value == NotificationRecipientUsersFilter.ALL_USERS ||
          item.value == NotificationRecipientUsersFilter.TENANT_ADMINISTRATORS ||
          item.value == NotificationRecipientUsersFilter.CUSTOMER_USERS ||
          item.value == NotificationRecipientUsersFilter.USER_LIST ||
          item.value == NotificationRecipientUsersFilter.ORIGINATOR_ENTITY_OWNER_USERS ||
          item.value == NotificationRecipientUsersFilter.AFFECTED_USER
        );
      });
    }
  });

  const inputFormSchemas: FormSchema[] = [
    { field: 'tenantId', component: 'Input', defaultValue: tenantId, show: false },
    {
      label: t('tb.notification.recipient.form.groupName'),
      field: 'name',
      component: 'Input',
      componentProps: {
        maxlength: 100,
      },
      required: true,
      colProps: { lg: 24, md: 24 },
    },
    {
      label: t('tb.notification.recipient.form.type'),
      field: 'configuration.type',
      component: 'RadioGroup',
      defaultValue: NotificationRecipientType.PLATFORM_USERS,
      slot: 'configurationType',
      colProps: { lg: 24, md: 24 },
    },

    {
      label: t('tb.notification.recipient.form.filterUsers'),
      field: 'configuration.usersFilter.type',
      component: 'Select',
      defaultValue: NotificationRecipientUsersFilter.ALL_USERS,
      componentProps: {
        options: usersFilterOptions,
        onChange: handleUserFilterChange,
      },
      colProps: { lg: 24, md: 24 },
    },
    {
      field: 'configuration.usersFilter.tenantEnable',
      component: 'RadioButtonGroup',
      defaultValue: 'tenant',
      slot: 'tenantEnable',
      colProps: { lg: 24, md: 24 },
      ifShow: false,
    },
    {
      field: 'configuration.usersFilter.tenantsIds',
      component: 'Select',
      componentProps: {
        placeholder: t('tb.notification.recipient.form.selectTenant'),
        mode: 'multiple',
        immediate: true,
        resultField: 'data',
        params: { pageSize: 50, page: 0, sortProperty: 'title', sortOrder: 'ASC' },
        mapFn: (item) => {
          return { label: item.title, value: item.id.id };
        },
        api: tenantList,
      },
      ifShow: false,
      colProps: { lg: 24, md: 24 },
    },
    {
      field: 'configuration.usersFilter.tenantProfilesIds',
      component: 'Select',
      componentProps: {
        placeholder: t('tb.notification.recipient.form.selectTenantProfile'),
        mode: 'multiple',
        immediate: true,
        resultField: 'data',
        params: { pageSize: 50, page: 0, sortProperty: 'name', sortOrder: 'ASC' },
        mapFn: (item) => {
          return { label: item.name, value: item.id.id };
        },
        api: tenantProfileInfoList,
      },
      ifShow: false,
      colProps: { lg: 24, md: 24 },
    },
    {
      label: t('tb.notification.recipient.form.customer'),
      field: 'configuration.usersFilter.customerId',
      component: 'Select',
      componentProps: {
        placeholder: t('tb.notification.recipient.form.selectCustomer'),
        immediate: true,
        resultField: 'data',
        params: { pageSize: 50, page: 0, sortProperty: 'title', sortOrder: 'ASC' },
        mapFn: (item) => {
          return { label: item.title, value: item.id.id };
        },
        api: customerList,
      },
      ifShow: false,
      colProps: { lg: 24, md: 24 },
    },
    {
      label: t('tb.notification.recipient.form.selectUsers'),
      field: 'configuration.usersFilter.usersIds',
      component: 'Select',
      componentProps: {
        placeholder: t('tb.notification.recipient.form.selectUsers'),
        mode: 'multiple',
        immediate: true,
        resultField: 'data',
        params: { pageSize: 50, page: 0, sortProperty: 'email', sortOrder: 'ASC' },
        mapFn: (item) => {
          return { label: item.email, value: item.id.id };
        },
        api: userList,
      },
      ifShow: false,
      colProps: { lg: 24, md: 24 },
    },

    {
      label: t('tb.notification.recipient.form.descriptionInfo'),
      field: 'configuration.description',
      component: 'InputTextArea',
      componentProps: {
        maxlength: 500,
      },
      colProps: { lg: 24, md: 24 },
    },
  ];

  const [registerForm, { resetFields, setFieldsValue, updateSchema, getFieldsValue, validate }] = useForm({
    layout: 'vertical',
    schemas: inputFormSchemas,
    baseColProps: { lg: 12, md: 24 },
  });

  const [registerModal, { setModalProps, closeModal }] = useModalInner(async (data) => {
    const ticket = session.next();
    busy.value = true;
    initializationFailed.value = true;
    extra.value = { type: 'PLATFORM_USERS' };
    conversations.value = [];
    conversationQuery++;
    setModalProps({ loading: true, cancelButtonProps: { disabled: true }, okButtonProps: { disabled: true } });
    try {
      record.value = { ...data } as NotificationTarget;
      await session.wait(resetFields(), ticket);
      if (data?.id?.id) {
        const res = await session.wait(getNotificationTargetById(data.id.id), ticket);
        record.value = (res || {}) as NotificationTarget;
      }
      if (
        NotificationRecipientUsersFilter.TENANT_ADMINISTRATORS == record.value?.configuration?.usersFilter?.type &&
        hasPermission(Authority.SYS_ADMIN)
      ) {
        (record.value.configuration.usersFilter as any).tenantEnable = isEmpty(
          record.value?.configuration?.usersFilter?.tenantsIds,
        )
          ? 'tenantProfile'
          : 'tenant';
      }

      await session.wait(
        updateSchema([
          {
            field: 'configuration.usersFilter.tenantEnable',
            defaultValue: 'tenant',
            ifShow:
              NotificationRecipientUsersFilter.TENANT_ADMINISTRATORS ==
                record.value?.configuration?.usersFilter?.type && hasPermission(Authority.SYS_ADMIN),
          },
          {
            field: 'configuration.usersFilter.tenantsIds',
            ifShow:
              NotificationRecipientUsersFilter.TENANT_ADMINISTRATORS ==
                record.value?.configuration?.usersFilter?.type &&
              (record.value?.configuration?.usersFilter as any)?.tenantEnable == 'tenant',
          },
          {
            field: 'configuration.usersFilter.tenantProfilesIds',
            ifShow:
              NotificationRecipientUsersFilter.TENANT_ADMINISTRATORS ==
                record.value?.configuration?.usersFilter?.type &&
              (record.value?.configuration?.usersFilter as any)?.tenantEnable == 'tenantProfile',
          },
          {
            field: 'configuration.usersFilter.customerId',
            ifShow: NotificationRecipientUsersFilter.CUSTOMER_USERS == record.value?.configuration?.usersFilter?.type,
          },
          {
            field: 'configuration.usersFilter.usersIds',
            ifShow: NotificationRecipientUsersFilter.USER_LIST == record.value?.configuration?.usersFilter?.type,
          },
        ]),
        ticket,
      );

      await session.wait(setFieldsValue(record.value), ticket);
      extra.value = cloneDraft(record.value.configuration || { type: 'PLATFORM_USERS' });
      await session.wait(changeRecipientType(extra.value.type, true), ticket);
      initializationFailed.value = false;
    } catch {
      if (session.active(ticket)) showMessage('通知接收者加载失败，请关闭后重试');
    } finally {
      if (session.active(ticket)) {
        setModalProps({
          loading: false,
          cancelButtonProps: { disabled: false },
          okButtonProps: { disabled: initializationFailed.value },
        });
        busy.value = false;
      }
    }
  });

  async function handleSubmit() {
    if (busy.value || initializationFailed.value) return;
    const ticket = session.current();
    busy.value = true;
    setModalProps({ confirmLoading: true, cancelButtonProps: { disabled: true } });
    try {
      const data: any = await session.wait(validate(), ticket);
      if (extra.value.type !== 'PLATFORM_USERS') {
        const errors = validateSchema(extra.value, extraSchema.value);
        if (errors.length) {
          showMessage(errors[0]);
          return;
        }
        data.configuration = {
          ...cloneDraft(record.value.configuration || {}),
          ...cloneDraft(extra.value),
          description: data.configuration?.description,
        };
        delete data.configuration.usersFilter;
      } else {
        data.configuration = {
          ...cloneDraft(record.value.configuration || {}),
          ...data.configuration,
          usersFilter: {
            ...cloneDraft(record.value.configuration?.usersFilter || {}),
            ...data.configuration.usersFilter,
          },
        };
        for (const key of ['webhookUrl', 'channelName', 'useOldApi', 'conversation', 'conversationType'])
          delete data.configuration[key];
      }
      setModalProps({ confirmLoading: true, cancelButtonProps: { disabled: true } });
      if (
        !isEmpty(data.configuration.usersFilter?.tenantsIds) &&
        !isArray(data.configuration.usersFilter?.tenantsIds)
      ) {
        data.configuration.usersFilter.tenantsIds = data.configuration.usersFilter.tenantsIds.split(',');
      }
      if (
        !isEmpty(data.configuration.usersFilter?.tenantProfilesIds) &&
        !isArray(data.configuration.usersFilter?.tenantProfilesIds)
      ) {
        data.configuration.usersFilter.tenantProfilesIds = data.configuration.usersFilter.tenantProfilesIds.split(',');
      }
      if (!isEmpty(data.configuration.usersFilter?.usersIds) && !isArray(data.configuration.usersFilter?.usersIds)) {
        data.configuration.usersFilter.usersIds = data.configuration.usersFilter.usersIds.split(',');
      }
      const res = await session.wait(
        saveNotificationTarget({ ...cloneDraft(record.value), ...data, id: record.value.id }),
        ticket,
      );
      showMessage(
        record.value.id?.id
          ? t('tb.notification.recipient.form.saveSuccessEdit')
          : t('tb.notification.recipient.form.saveSuccessAdd'),
      );
      closeModal();
      emit('success');
    } catch (error: any) {
      if (!session.active(ticket)) return;
      if (error && error.errorFields) {
        showMessage(t('common.validateError'));
      }
      showMessage('通知接收者保存失败，请检查字段、权限和版本');
    } finally {
      if (session.active(ticket)) {
        busy.value = false;
        setModalProps({ confirmLoading: false, cancelButtonProps: { disabled: false } });
      }
    }
  }

  async function changeRecipientType(type: string, preserve = false) {
    if (busy.value && !preserve) return;
    const ticket = session.current();
    conversationQuery++;
    conversations.value = [];
    if (preserve && type === 'PLATFORM_USERS') {
      await session.wait(updateSchema([{ field: 'configuration.usersFilter.type', ifShow: true }]), ticket);
      return;
    }
    if (!preserve)
      extra.value = {
        type,
        ...(type === 'SLACK'
          ? { conversationType: 'PUBLIC_CHANNEL' }
          : type === 'MICROSOFT_TEAMS'
            ? { useOldApi: true }
            : {}),
      };
    const fields = [
      'configuration.usersFilter.type',
      'configuration.usersFilter.tenantEnable',
      'configuration.usersFilter.tenantsIds',
      'configuration.usersFilter.tenantProfilesIds',
      'configuration.usersFilter.customerId',
      'configuration.usersFilter.usersIds',
    ];
    await session.wait(
      updateSchema(
        fields.map((field) => ({
          field,
          ifShow: type === 'PLATFORM_USERS' && field === 'configuration.usersFilter.type',
        })),
      ),
      ticket,
    );
    if (type === 'PLATFORM_USERS')
      await session.wait(
        handleUserFilterChange(getFieldsValue().configuration?.usersFilter?.type || 'ALL_USERS'),
        ticket,
      );
  }
  async function loadConversations() {
    if (busy.value || conversationLoading.value) return;
    const sessionTicket = session.current();
    const conversationType = extra.value.conversationType;
    const ticket = ++conversationQuery;
    conversationLoading.value = true;
    try {
      const list = await session.wait(slackConversations(conversationType), sessionTicket);
      if (
        ticket === conversationQuery &&
        extra.value.type === 'SLACK' &&
        conversationType === extra.value.conversationType
      )
        conversations.value = list;
    } catch {
      if (ticket === conversationQuery) showMessage('Slack 会话加载失败，请先保存有效 Bot Token');
    } finally {
      if (ticket === conversationQuery) conversationLoading.value = false;
    }
  }
  function chooseConversation(id: string) {
    if (busy.value) return;
    extra.value.conversation = cloneDraft(conversations.value.find((c) => c.id === id));
  }

  async function handleUserFilterChange(value: string) {
    if (busy.value) return;
    const ticket = session.current();
    const record = getFieldsValue();
    const configuration = record.configuration;
    await session.wait(
      setFieldsValue({
        ...record,
        configuration: {
          ...configuration,
          usersFilter: {
            tenantEnable: 'tenant',
            type: value,
          } as any,
        },
      }),
      ticket,
    );
    await session.wait(
      updateSchema([
        {
          field: 'configuration.usersFilter.tenantEnable',
          defaultValue: 'tenant',
          ifShow: NotificationRecipientUsersFilter.TENANT_ADMINISTRATORS == value && hasPermission(Authority.SYS_ADMIN),
        },
        {
          field: 'configuration.usersFilter.tenantsIds',
          ifShow: NotificationRecipientUsersFilter.TENANT_ADMINISTRATORS == value && hasPermission(Authority.SYS_ADMIN),
        },
        {
          field: 'configuration.usersFilter.tenantProfilesIds',
          ifShow: false,
        },
        {
          field: 'configuration.usersFilter.customerId',
          ifShow: NotificationRecipientUsersFilter.CUSTOMER_USERS == value,
        },
        {
          field: 'configuration.usersFilter.usersIds',
          ifShow: NotificationRecipientUsersFilter.USER_LIST == value,
        },
      ]),
      ticket,
    );
  }

  async function handleTenantEnableChange(e: any) {
    if (busy.value) return;
    const ticket = session.current();
    const value = e?.target?.value;
    const record = getFieldsValue();
    const configuration = record.configuration;
    await session.wait(
      setFieldsValue({
        ...record,
        configuration: {
          ...configuration,
          usersFilter: {
            tenantEnable: value,
            type: NotificationRecipientUsersFilter.TENANT_ADMINISTRATORS,
          } as any,
        },
      }),
      ticket,
    );
    await session.wait(
      updateSchema([
        {
          field: 'configuration.usersFilter.tenantsIds',
          ifShow: value == 'tenant',
        },
        {
          field: 'configuration.usersFilter.tenantProfilesIds',
          ifShow: value == 'tenantProfile',
        },
      ]),
      ticket,
    );
  }
</script>
