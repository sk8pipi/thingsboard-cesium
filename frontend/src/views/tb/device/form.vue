<template>
  <BasicModal
    v-bind="$attrs"
    :showFooter="true"
    @register="registerModal"
    @ok="handleSubmit"
    @cancel="invalidate"
    @open-change="onOpen"
    width="40%"
    :show-ok-btn="hasPermission(Authority.TENANT_ADMIN)"
  >
    <template #title>
      <Icon :icon="getTitle.icon" class="pr-1 m-1" />
      <span> {{ getTitle.value }} </span>
    </template>
    <BasicForm @register="registerForm">
      <template #gateway="{ model, field }">
        <Checkbox v-model:checked="model[field]" @change="handleGatewayChange">{{
          t('tb.device.form.isGateway')
        }}</Checkbox>
      </template>
      <template #overwriteActivityTime="{ model, field }">
        <Checkbox v-model:checked="model[field]">{{ t('tb.device.form.overwriteActivityTime') }}</Checkbox>
      </template>
    </BasicForm>
    <Alert v-if="formError" :message="formError" type="error" />
    <div v-if="profile && !videoDevice"
      ><strong>设备传输参数：{{ profile.transportType || 'DEFAULT' }}</strong>
      <SchemaFields :value="transport" :schema="transportSchema" />
      <OtaAssignment :profile-id="profile.id.id" :value="ota" />
      <template v-if="!record.id?.id">
        <Checkbox v-model:checked="withCredentials">创建设备时同时指定凭证</Checkbox>
        <CredentialFields v-if="withCredentials" :value="credentials" :types="allowedCredentials" />
      </template>
    </div>
  </BasicModal>
</template>
<script lang="ts" setup name="ViewsTbDeviceForm">
  import { ref, unref, computed, onBeforeUnmount } from 'vue';
  import { useI18n } from '/@/hooks/web/useI18n';
  import { useMessage } from '/@/hooks/web/useMessage';
  import { router } from '/@/router';
  import { Icon } from '/@/components/Icon';
  import { Checkbox, Alert } from 'ant-design-vue';

  import { BasicForm, FormSchema, useForm } from '/@/components/Form';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { useUserStore } from '/@/store/modules/user';
  import { DeviceInfo, getDeviceById, saveDevice, saveDeviceWithCredentials } from '/@/api/tb/device';
  import { deviceProfileList, getDefaultDeviceProfileInfo, getDeviceProfileById } from '/@/api/tb/deviceProfile';
  import { customerList } from '/@/api/tb/customer';
  import { isEmpty } from 'lodash-es';
  import { usePermission } from '/@/hooks/web/usePermission';
  import { Authority } from '/@/enums/authorityEnum';
  import { NULL_UUID } from '/#/constant';
  import { EntityType } from '/@/enums/entityTypeEnum';

  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import {
    credentialTypes,
    newCredentialDraft,
    serializeCredentials,
    deviceTransportDefault,
    deviceTransportSchema,
    mergeDeviceDraft,
    isVideoProfile,
  } from '/@/utils/tb/deviceOnboarding';
  import { validateSchema } from '/@/utils/tb/schema';
  import SchemaFields from '../components/SchemaFields.vue';
  import CredentialFields from './CredentialFields.vue';
  import OtaAssignment from './OtaAssignment.vue';
  const profile = ref<any>(),
    transport = ref<any>({}),
    ota = ref<any>({});
  const credentials = ref<any>(newCredentialDraft()),
    withCredentials = ref(false),
    formError = ref('');
  const videoDevice = computed(() => isVideoProfile(profile.value));
  const transportSchema = computed(() => deviceTransportSchema(profile.value?.transportType || 'DEFAULT'));
  const allowedCredentials = computed(() => credentialTypes[profile.value?.transportType || 'DEFAULT'] || []);
  let generation = 0,
    profileGeneration = 0;
  function invalidate() {
    generation++;
    profileGeneration++;
    credentials.value = newCredentialDraft();
    profile.value = undefined;
    transport.value = {};
  }
  function onOpen(open: boolean) {
    if (!open) invalidate();
  }
  onBeforeUnmount(invalidate);
  async function changeProfile(id: string) {
    const current = generation,
      ticket = ++profileGeneration;
    profile.value = undefined;
    try {
      const data = await getDeviceProfileById(id);
      if (current !== generation || ticket !== profileGeneration) return;
      const type = data.transportType || 'DEFAULT';
      if (transport.value.type !== type) transport.value = deviceTransportDefault(type);
      profile.value = data;
      if (!allowedCredentials.value.includes(credentials.value.credentialsType))
        credentials.value = newCredentialDraft(allowedCredentials.value[0]);
      formError.value = '';
    } catch {
      if (current === generation && ticket === profileGeneration) formError.value = '设备配置读取失败';
    }
  }
  const emit = defineEmits(['success', 'register']);

  const { t } = useI18n('tb');
  const { hasPermission } = usePermission();
  const userStore = useUserStore();
  const { showMessage } = useMessage();
  const { meta } = unref(router.currentRoute);
  const record = ref<DeviceInfo>({} as DeviceInfo);
  const getTitle = computed(() => ({
    icon: meta.icon || 'ant-design:book-outlined',
    value: record.value.id?.id ? t('tb.device.action.edit') : t('tb.device.action.add'),
  }));

  const inputFormSchemas: FormSchema[] = [
    { field: 'tenantId', component: 'Input', defaultValue: userStore.getUserInfo.tenantId, show: false },
    { field: 'deviceProfileId.entityType', component: 'Input', defaultValue: EntityType.DEVICE_PROFILE, show: false },
    {
      label: t('tb.device.form.deviceName'),
      field: 'name',
      component: 'Input',
      componentProps: {
        maxlength: 100,
        placeholder: t('tb.device.form.deviceNamePlaceholder'),
      },
      required: true,
    },
    {
      label: t('tb.device.form.deviceLabel'),
      field: 'label',
      component: 'Input',
      componentProps: {
        maxlength: 100,
        placeholder: t('tb.device.form.deviceLabelPlaceholder'),
      },
    },

    {
      label: t('tb.device.form.deviceProfile'),
      field: 'deviceProfileId.id',
      component: 'Select',
      componentProps: {
        immediate: true,
        resultField: 'data',
        params: { pageSize: 50, page: 0, sortProperty: 'name', sortOrder: 'ASC' },
        mapFn: (item) => {
          return { label: item.name, value: item.id.id };
        },
        api: deviceProfileList,
        onChange: changeProfile,
      },
      required: true,
    },
    {
      label: t('tb.device.form.assignCustomer'),
      field: 'customerId.id',
      component: 'Select',
      componentProps: {
        immediate: true,
        allowClear: true,
        resultField: 'data',
        params: { pageSize: 50, page: 0, sortProperty: 'title', sortOrder: 'ASC' },
        mapFn: (item) => {
          return { label: item.title, value: item.id.id };
        },
        api: customerList,
      },
    },
    {
      field: 'additionalInfo.gateway',
      component: 'Checkbox',
      defaultValue: false,
      slot: 'gateway',
      colProps: { lg: 12, md: 12 },
    },
    {
      field: 'additionalInfo.overwriteActivityTime',
      component: 'Checkbox',
      defaultValue: false,
      slot: 'overwriteActivityTime',
      ifShow: false,
      colProps: { lg: 12, md: 12 },
    },
    {
      label: t('tb.device.form.longitude'),
      field: 'additionalInfo.longitude',
      component: 'InputNumber',
      componentProps: {
        min: -180,
        max: 180,
        precision: 8,
        style: { width: '100%' },
      },
      colProps: { lg: 8, md: 24 },
    },
    {
      label: t('tb.device.form.latitude'),
      field: 'additionalInfo.latitude',
      component: 'InputNumber',
      componentProps: {
        min: -90,
        max: 90,
        precision: 8,
        style: { width: '100%' },
      },
      colProps: { lg: 8, md: 24 },
    },
    {
      label: t('tb.device.form.altitude'),
      field: 'additionalInfo.altitude',
      component: 'InputNumber',
      componentProps: {
        precision: 3,
        style: { width: '100%' },
      },
      colProps: { lg: 8, md: 24 },
    },

    {
      label: t('tb.device.form.description'),
      field: 'additionalInfo.description',
      component: 'InputTextArea',
      componentProps: {
        maxlength: 500,
      },
    },
  ];

  const [registerForm, { resetFields, setFieldsValue, updateSchema, validate }] = useForm({
    labelWidth: 120,
    schemas: inputFormSchemas,
    baseColProps: { lg: 24, md: 24 },
  });

  const [registerModal, { setModalProps, closeModal }] = useModalInner(async (data) => {
    const current = ++generation;
    setModalProps({ loading: true, confirmLoading: false });
    formError.value = '';
    profile.value = undefined;
    withCredentials.value = false;
    credentials.value = newCredentialDraft();
    try {
      await resetFields();
      const draft = data?.id?.id ? await getDeviceById(data.id.id) : cloneDraft(data);
      if (!draft.deviceProfileId?.id) draft.deviceProfileId = (await getDefaultDeviceProfileInfo()).id;
      if (current !== generation) return;
      record.value = cloneDraft(draft) as DeviceInfo;
      transport.value = cloneDraft(draft.deviceData?.transportConfiguration || { type: 'DEFAULT' });
      ota.value = { firmwareId: draft.firmwareId || null, softwareId: draft.softwareId || null };
      await changeProfile(draft.deviceProfileId.id);
      if (current !== generation) return;
      if (record.value.customerId?.id === NULL_UUID) record.value.customerId = undefined;
      await handleGatewayChange({ target: { checked: draft.additionalInfo?.gateway || false } });
      if (current !== generation) return;
      await setFieldsValue(record.value);
    } catch {
      if (current === generation) formError.value = '设备信息加载失败，请关闭后重试';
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
      data.customerId = isEmpty(data.customerId?.id)
        ? null
        : { entityType: EntityType.CUSTOMER, id: data.customerId.id };

      if (!profile.value) throw new Error('请等待设备配置读取完成');
      const errors = validateSchema(transport.value, transportSchema.value);
      if (errors.length) throw new Error(errors[0]);
      const device = mergeDeviceDraft(record.value, { ...data, ...ota.value }, transport.value);
      if (!record.value.id?.id && withCredentials.value && !videoDevice.value) {
        await saveDeviceWithCredentials({ device, credentials: serializeCredentials(credentials.value) });
      } else await saveDevice(device);
      if (current !== generation) return;
      showMessage(record.value.id?.id ? t('tb.device.action.editSuccess') : t('tb.device.action.addSuccess'));
      closeModal();
      emit('success', data);
    } catch (error: any) {
      if (current !== generation) return;
      if (error && error.errorFields) {
        showMessage(t('common.validateError'));
      } else
        formError.value = error?.response ? '设备保存失败，请检查格式、版本或权限' : error?.message || '设备保存失败';
    } finally {
      if (current === generation) setModalProps({ confirmLoading: false });
    }
  }

  async function handleGatewayChange({ target: { checked } }) {
    await updateSchema({
      field: 'additionalInfo.overwriteActivityTime',
      component: 'Checkbox',
      defaultValue: false,
      slot: 'overwriteActivityTime',
      ifShow: checked,
      colProps: { lg: 12, md: 12 },
    });
  }
</script>
