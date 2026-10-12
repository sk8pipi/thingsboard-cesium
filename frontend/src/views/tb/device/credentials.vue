<template>
  <BasicModal
    v-bind="$attrs"
    @register="registerModal"
    @ok="submit"
    @cancel="invalidate"
    @open-change="onOpen"
    :show-ok-btn="!blocked && editable"
    width="650px"
  >
    <template #title>管理设备凭证</template>
    <Alert v-if="error" :message="error" type="error" />
    <Alert v-if="blocked" message="摄像头使用设备 UUID 和视频绑定管理，不展示设备凭证。" />
    <CredentialFields v-else-if="loaded" :value="draft" :types="types" :disabled="!editable" />
  </BasicModal>
</template>
<script setup lang="ts">
  import { ref, computed, onBeforeUnmount } from 'vue';
  import { Alert, message } from 'ant-design-vue';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { getDeviceById, getDeviceCredentialsByDeviceId, updateDeviceCredentials } from '/@/api/tb/device';
  import { getDeviceProfileInfoById } from '/@/api/tb/deviceProfile';
  import { usePermission } from '/@/hooks/web/usePermission';
  import { Authority } from '/@/enums/authorityEnum';
  import { credentialDraft, serializeCredentials, credentialTypes, isVideoProfile } from '/@/utils/tb/deviceOnboarding';
  import CredentialFields from './CredentialFields.vue';
  const emit = defineEmits(['register', 'success']);
  const { hasPermission } = usePermission();
  const editable = computed(() => hasPermission(Authority.TENANT_ADMIN));
  const draft = ref<any>({}),
    original = ref<any>({}),
    types = ref<string[]>([]);
  const blocked = ref(true),
    loaded = ref(false),
    error = ref('');
  let generation = 0;
  function invalidate() {
    generation++;
    draft.value = {};
    original.value = {};
    loaded.value = false;
  }
  function onOpen(open: boolean) {
    if (!open) invalidate();
  }
  onBeforeUnmount(invalidate);
  const [registerModal, { setModalProps, closeModal }] = useModalInner(async (data) => {
    const current = ++generation;
    blocked.value = true;
    loaded.value = false;
    error.value = '';
    draft.value = {};
    original.value = {};
    setModalProps({ loading: true, confirmLoading: false });
    try {
      const device = await getDeviceById(data.id.id);
      const profile = await getDeviceProfileInfoById(device.deviceProfileId!.id);
      if (current !== generation) return;
      blocked.value = isVideoProfile(profile);
      if (blocked.value) return;
      const credentials = await getDeviceCredentialsByDeviceId(device.id.id);
      if (current !== generation) return;
      original.value = credentials;
      draft.value = credentialDraft(credentials);
      types.value = credentialTypes[profile.transportType || 'DEFAULT'] || [];
      if (!types.value.includes(credentials.credentialsType))
        types.value = [credentials.credentialsType, ...types.value];
      loaded.value = true;
    } catch {
      if (current === generation) error.value = '无法读取设备凭证或配置，请刷新重试';
    } finally {
      if (current === generation) setModalProps({ loading: false });
    }
  });
  async function submit() {
    if (blocked.value || !loaded.value || !editable.value) return;
    let payload: any;
    try {
      payload = serializeCredentials(draft.value, original.value);
    } catch (e: any) {
      error.value = e.message;
      return;
    }
    const current = generation;
    setModalProps({ confirmLoading: true });
    try {
      await updateDeviceCredentials(payload);
      if (current !== generation) return;
      message.success('凭证已保存');
      emit('success');
      closeModal();
      invalidate();
    } catch {
      if (current === generation) error.value = '凭证保存失败，请检查格式、唯一性或版本冲突';
    } finally {
      if (current === generation) setModalProps({ confirmLoading: false });
    }
  }
</script>
