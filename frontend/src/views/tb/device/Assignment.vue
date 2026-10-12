<template>
  <Modal :open="open" title="设备归属管理" :confirm-loading="busy" @ok="submit" @cancel="close">
    <Alert v-if="error" :message="error" type="error" />
    <Select v-model:value="action" :options="actions" :disabled="busy" style="width: 100%" />
    <Input v-if="action === 'claim'" v-model:value="name" class="my-3" placeholder="设备名称" />
    <Input.Password
      v-if="action === 'claim'"
      v-model:value="secret"
      class="my-3"
      placeholder="认领密钥（可选）"
      autocomplete="new-password"
    />
    <Input v-if="action === 'transfer'" v-model:value="target" class="my-3" placeholder="目标租户 UUID" />
    <Select
      v-if="action === 'edge'"
      v-model:value="target"
      :options="edges"
      style="width: 100%"
      class="my-3"
      show-search
      :filter-option="false"
      @search="loadEdges"
      placeholder="搜索边缘实例"
    />
    <Checkbox v-if="action === 'edge'" v-model:checked="assign">分配（取消勾选为解除分配）</Checkbox>
    <Alert
      v-if="action === 'transfer'"
      class="my-3"
      type="warning"
      message="转移会改变设备租户和关联数据归属，成功后请在目标租户核对。"
    />
    <p v-if="action === 'reclaim'">解除 {{ record?.name }} 的认领。</p>
  </Modal>
</template>
<script setup lang="ts">
  import { ref, computed, watch, onBeforeUnmount } from 'vue';
  import { Modal, Select, Input, Checkbox, Alert, message } from 'ant-design-vue';
  import {
    claimDevice,
    reClaimDevice,
    assignDeviceToTenant,
    assignDeviceToEdge,
    unAssignDeviceFromEdge,
  } from '/@/api/tb/device';
  import { defHttp } from '/@/utils/http/axios';
  import { usePermission } from '/@/hooks/web/usePermission';
  import { Authority } from '/@/enums/authorityEnum';
  const props = defineProps<{ open: boolean; record?: any }>(),
    emit = defineEmits(['update:open', 'success']);
  const { hasPermission } = usePermission();
  const action = ref('claim'),
    name = ref(''),
    secret = ref(''),
    target = ref<string>(),
    assign = ref(true),
    busy = ref(false),
    error = ref(''),
    edges = ref<any[]>([]);
  let generation = 0,
    search = 0;
  const actions = computed(() =>
    !props.record?.id
      ? [{ value: 'claim', label: '认领设备' }]
      : [
          { value: 'reclaim', label: '解除认领' },
          ...(hasPermission(Authority.TENANT_ADMIN)
            ? [
                { value: 'edge', label: '分配到边缘实例' },
                { value: 'transfer', label: '转移到其他租户' },
              ]
            : []),
        ],
  );
  watch(
    () => props.open,
    (open) => {
      generation++;
      busy.value = false;
      secret.value = '';
      error.value = '';
      target.value = undefined;
      if (open) {
        action.value = actions.value[0].value;
        name.value = props.record?.name || '';
        loadEdges('');
      }
    },
  );
  function close() {
    if (!busy.value) {
      generation++;
      secret.value = '';
      emit('update:open', false);
    }
  }
  onBeforeUnmount(() => {
    generation++;
    secret.value = '';
  });
  async function loadEdges(textSearch: string) {
    if (!hasPermission(Authority.TENANT_ADMIN)) return;
    const current = generation,
      ticket = ++search;
    try {
      const page: any = await defHttp.get({
        url: '/api/tenant/edgeInfos',
        params: { page: 0, pageSize: 50, textSearch },
      });
      if (current === generation && ticket === search)
        edges.value = page.data.map((e) => ({ value: e.id.id, label: e.name }));
    } catch {
      if (current === generation) error.value = '边缘目录加载失败';
    }
  }
  async function submit() {
    if (busy.value) return;
    if (action.value === 'claim' && !name.value.trim()) {
      error.value = '请填写设备名称';
      return;
    }
    if (
      action.value === 'transfer' &&
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(target.value || '')
    ) {
      error.value = '目标租户 UUID 无效';
      return;
    }
    if (action.value === 'edge' && !target.value) {
      error.value = '请选择边缘实例';
      return;
    }
    busy.value = true;
    const current = generation;
    error.value = '';
    try {
      if (action.value === 'claim') {
        const result = await claimDevice(name.value.trim(), secret.value || undefined);
        if (current !== generation) return;
        if (result.response !== 'SUCCESS') {
          error.value = '设备认领失败或已被认领';
          return;
        }
      } else if (action.value === 'reclaim') await reClaimDevice(props.record.name);
      else if (action.value === 'transfer') await assignDeviceToTenant(target.value!, props.record.id.id);
      else if (assign.value) await assignDeviceToEdge(target.value!, props.record.id.id);
      else await unAssignDeviceFromEdge(target.value!, props.record.id.id);
      if (current !== generation) return;
      message.success('操作完成');
      emit('success');
      secret.value = '';
      emit('update:open', false);
    } catch {
      if (current === generation) error.value = '操作失败，请检查权限、目标归属、认领有效期与密钥';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
</script>
