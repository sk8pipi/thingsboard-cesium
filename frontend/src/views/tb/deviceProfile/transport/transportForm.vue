<template>
  <div class="device-profile-transport-form">
    <BasicForm @register="registerForm" />
    <p class="text-help ml-4" v-if="TransportType.DEFAULT == currentTransportType">
      {{ t('tb.deviceProfile.transport.basicSupport') }}
    </p>
    <MQTT ref="mqttFrom" v-if="TransportType.MQTT == currentTransportType" />
    <COAP ref="coapFrom" v-if="TransportType.COAP == currentTransportType" />
    <ProtocolFields ref="protocolFrom" v-if="['LWM2M', 'SNMP'].includes(currentTransportType)" />
    <Alert v-if="!supported" type="error" message="当前 ThingsBoard 4.3 后端不支持此协议，请勿保存此配置。" />
  </div>
</template>
<script lang="ts" setup name="DeviceProfileTransportForm">
  import { ref, nextTick, computed } from 'vue';
  import { cloneDeep } from 'lodash-es';
  import { Alert } from 'ant-design-vue';
  import ProtocolFields from './ProtocolFields.vue';
  import { lwm2mDefault, snmpDefault } from '/@/utils/tb/transportSchemas';
  import MQTT from './mqtt.vue';
  import COAP from './coap.vue';
  import { useI18n } from '/@/hooks/web/useI18n';
  import { BasicForm, FormSchema, useForm } from '/@/components/Form';
  import { TRANSPORT_TYPE_OPTIONS, TransportType } from '/@/enums/deviceEnum';
  import { NamePath } from 'ant-design-vue/es/form/interface';

  const emit = defineEmits(['success', 'register']);
  const { t } = useI18n('tb');

  const record = ref<any>({});

  const currentTransportType = ref(TransportType.DEFAULT);

  const mqttFrom = ref<any>(null);
  const coapFrom = ref<any>(null);
  const protocolFrom = ref<any>(null);
  const drafts: Record<string, any> = {};
  let generation = 0;
  const supported = computed(() => TRANSPORT_TYPE_OPTIONS.some((o) => o.value === currentTransportType.value));

  const inputFormSchemas: FormSchema[] = [
    {
      label: t('tb.deviceProfile.transport.type'),
      field: 'type',
      component: 'Select',
      defaultValue: TransportType.DEFAULT,
      componentProps: {
        placeholder: t('tb.deviceProfile.transport.typePlaceholder'),
        options: TRANSPORT_TYPE_OPTIONS,
        onChange: handleTransportTypeChange,
      },
      required: true,
    },
  ];

  const [registerForm, { resetFields, setFieldsValue, updateSchema, getFieldsValue, validate }] = useForm({
    labelWidth: 100,
    schemas: inputFormSchemas,
    baseColProps: { lg: 24, md: 24 },
  });

  async function setConfigFieldsValue(values: any) {
    await resetFields();
    Object.keys(drafts).forEach((key) => delete drafts[key]);
    record.value = cloneDeep(values);
    drafts[values.type || TransportType.DEFAULT] = cloneDeep(values);
    await handleTransportTypeChange(values.type || TransportType.DEFAULT, true);
    await setFieldsValue(values);
  }

  async function validateFieldsValue(nameList?: NamePath[]) {
    try {
      if (!supported.value) throw new Error('当前后端不支持此协议');
      let result = { ...cloneDeep(drafts[currentTransportType.value] || {}), type: currentTransportType.value };
      if (mqttFrom.value) {
        const mqttData = await mqttFrom.value.validate(nameList);
        result = { ...result, ...mqttData };
      }
      if (coapFrom.value) {
        const coapData = await coapFrom.value.validate(nameList);
        result = { ...result, ...coapData };
      }
      if (protocolFrom.value) result = { ...result, ...(await protocolFrom.value.validate(nameList)) };
      drafts[currentTransportType.value] = cloneDeep(result);
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  defineExpose({ getFieldsValue, validate: validateFieldsValue, resetFields, setFieldsValue: setConfigFieldsValue });

  async function handleTransportTypeChange(type: TransportType, initial = false) {
    const current = ++generation;
    if (!initial) {
      const child = mqttFrom.value || coapFrom.value || protocolFrom.value;
      const getter = child?.getDraftValue || child?.getFieldsValue;
      if (getter)
        drafts[currentTransportType.value] = {
          ...cloneDeep(drafts[currentTransportType.value] || {}),
          ...cloneDeep(getter()),
        };
    }
    currentTransportType.value = type;
    await nextTick();
    if (current !== generation) return;
    const values =
      drafts[type] ||
      (type === TransportType.LWM2M ? lwm2mDefault() : type === TransportType.SNMP ? snmpDefault() : { type });
    drafts[type] = cloneDeep(values);
    if (TransportType.MQTT == type && mqttFrom.value) {
      await mqttFrom.value.setFieldsValue(values);
    }
    if (TransportType.COAP == type && coapFrom.value) {
      await coapFrom.value.setFieldsValue(values);
    }
    if (protocolFrom.value) protocolFrom.value.setFieldsValue(values);
  }
</script>
<style lang="less">
  .device-profile-transport-form {
  }
</style>
