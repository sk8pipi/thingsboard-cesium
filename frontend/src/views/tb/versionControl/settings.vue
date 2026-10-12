<template>
  <Alert v-if="error" :message="error" type="error" class="mb-3" />
  <Button :loading="loading" :disabled="busy" @click="load()">重新加载配置</Button>
  <Tabs :destroy-inactive-tab-pane="true">
    <Tabs.TabPane key="repo" tab="远程仓库">
      <p
        >密码/私钥显示为空表示后端隐藏了已保存秘密；不修改保持 null
        即保留，输入空字符串后保存会清除。提交新私钥时须同时填写其新口令，不会沿用旧口令。</p
      >
      <SchemaFields v-if="value" :value="value" :schema="schema" :disabled="busy || loading" />
      <div class="flex gap-2 my-3"
        ><Button :loading="busy" :disabled="loading" @click="check">检查访问</Button
        ><Button type="primary" :loading="busy" :disabled="loading" @click="save">保存仓库</Button>
        <Popconfirm title="移除仓库配置？自动提交和版本操作将不可用。远程仓库不会删除。" @confirm="remove"
          ><Button danger :disabled="busy || loading || !configured">移除配置</Button></Popconfirm
        ></div
      >
      <Alert v-if="notice" :message="notice" type="info" />
    </Tabs.TabPane>
    <Tabs.TabPane key="auto" tab="自动提交">
      <p>对勾选的实体类型启用自动提交。仓库只读时后端不会执行自动提交。</p>
      <Alert v-if="!configured" message="请先保存远程仓库配置，再设置自动提交。" type="info" class="my-3" />
      <Checkbox.Group
        :value="Object.keys(auto || {})"
        :options="vcTypes"
        :disabled="busy || loading || !configured"
        @change="selectTypes"
      />
      <div v-for="(config, type) in auto" :key="type" class="border p-3 my-3"
        ><strong>{{ type }}</strong
        ><SchemaFields :value="config" :schema="autoSchema(String(type))" :disabled="busy || loading"
      /></div>
      <Button type="primary" :loading="busy" :disabled="loading || !configured" @click="saveAuto">保存自动提交</Button>
      <Popconfirm title="删除全部自动提交设置？" @confirm="removeAuto"
        ><Button danger :disabled="busy || loading || !configured" class="mx-3">移除自动提交</Button></Popconfirm
      >
    </Tabs.TabPane>
  </Tabs>
</template>
<script setup lang="ts">
  import { ref, onMounted, onBeforeUnmount } from 'vue';
  import { Alert, Button, Tabs, Popconfirm, Checkbox } from 'ant-design-vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import {
    repositorySettings,
    repositoryInfo,
    saveRepository,
    checkRepository,
    deleteRepository,
    autoCommitSettings,
    autoCommitSettingsExists,
    saveAutoCommit,
    deleteAutoCommit,
  } from '/@/api/tb/versionControl';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { validateSchema, type Schema } from '/@/utils/tb/schema';
  import { vcTypes, relatedSchema, relatedDefaults, validateBranch } from '/@/utils/tb/versionControl';
  const emit = defineEmits(['changed']);
  const value = ref<any>(),
    configured = ref(false),
    auto = ref<any>({}),
    error = ref(''),
    notice = ref(''),
    loading = ref(false),
    busy = ref(false);
  let generation = 0,
    query = 0;
  const schema: Schema = {
    repositoryUri: { label: '仓库URI', required: true },
    defaultBranch: { label: '默认分支' },
    readOnly: { label: '只读仓库', kind: 'boolean' },
    showMergeCommits: { label: '显示合并提交', kind: 'boolean' },
    authMethod: { label: '认证方式', options: ['USERNAME_PASSWORD', 'PRIVATE_KEY'], required: true },
    username: { label: '用户名', visible: (v) => v.authMethod === 'USERNAME_PASSWORD' },
    password: {
      label: '新密码（保持null沿用原值）',
      kind: 'secret',
      visible: (v) => v.authMethod === 'USERNAME_PASSWORD',
    },
    privateKeyFileName: { label: '私钥文件名', required: true, visible: (v) => v.authMethod === 'PRIVATE_KEY' },
    privateKey: {
      label: '新私钥（PEM）',
      kind: 'secret',
      multiline: true,
      visible: (v) => v.authMethod === 'PRIVATE_KEY',
    },
    privateKeyPassword: { label: '私钥口令', kind: 'secret', visible: (v) => v.authMethod === 'PRIVATE_KEY' },
  };
  const autoSchema = (type: string): Schema => ({
    branch: { label: '提交分支', required: true },
    ...relatedSchema(type),
  });
  async function load(internal = false) {
    if (busy.value && internal !== true) return;
    const current = generation,
      ticket = ++query;
    loading.value = true;
    error.value = '';
    try {
      const info = await repositoryInfo();
      if (current !== generation || ticket !== query) return;
      configured.value = info.configured;
      const repository = info.configured
        ? cloneDraft(await repositorySettings())
        : {
            repositoryUri: '',
            defaultBranch: 'main',
            authMethod: 'USERNAME_PASSWORD',
            readOnly: false,
            showMergeCommits: false,
            password: null,
            privateKey: null,
            privateKeyPassword: null,
          };
      if (current !== generation || ticket !== query) return;
      value.value = repository;
      const exists = await autoCommitSettingsExists();
      if (current !== generation || ticket !== query) return;
      const data = exists ? await autoCommitSettings() : {};
      if (current === generation && ticket === query) auto.value = cloneDraft(data || {});
    } catch {
      if (current === generation && ticket === query) error.value = '仓库或自动提交配置读取失败';
    } finally {
      if (current === generation && ticket === query) loading.value = false;
    }
  }
  function selectTypes(types: any[]) {
    auto.value = Object.fromEntries(
      types.map((type) => [
        type,
        auto.value[type] || { branch: value.value?.defaultBranch || 'main', ...relatedDefaults(type) },
      ]),
    );
  }
  async function execute(action: (active: () => boolean) => Promise<any>, message: string) {
    if (busy.value || loading.value) return;
    const current = generation;
    busy.value = true;
    error.value = '';
    notice.value = '';
    try {
      await action(() => current === generation);
      if (current === generation) {
        notice.value = message;
      }
    } catch {
      if (current === generation) error.value = '仓库操作失败，请检查配置、权限和后端日志';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  function validRepository() {
    const errors = validateSchema(value.value, schema);
    if (errors.length) {
      error.value = errors[0];
      return false;
    }
    try {
      if (value.value.defaultBranch) validateBranch(value.value.defaultBranch);
    } catch {
      error.value = '默认分支无效';
      return false;
    }
    return true;
  }
  const check = () => {
    if (value.value && validRepository()) execute(() => checkRepository(cloneDraft(value.value)), '仓库访问检查通过');
  };
  const save = () => {
    if (value.value && validRepository())
      execute(async (active) => {
        await saveRepository(cloneDraft(value.value));
        if (active() && value.value) {
          value.value.password = null;
          value.value.privateKey = null;
          value.value.privateKeyPassword = null;
          configured.value = true;
          emit('changed');
        }
      }, '仓库配置已保存');
  };
  const remove = () =>
    execute(async (active) => {
      await deleteRepository();
      if (active()) {
        configured.value = false;
        emit('changed');
        await load(true);
      }
    }, '仓库配置已移除');
  function saveAuto() {
    if (!configured.value) return;
    try {
      for (const [type, config] of Object.entries(auto.value)) {
        if (!vcTypes.includes(type)) throw new Error('不支持的自动提交实体类型');
        const errors = validateSchema(config, autoSchema(type));
        if (errors.length) throw new Error(errors[0]);
        validateBranch((config as any).branch);
      }
    } catch (e) {
      error.value = (e as Error).message;
      return;
    }
    execute(() => saveAutoCommit(cloneDraft(auto.value)), '自动提交配置已保存');
  }
  const removeAuto = () =>
    execute(async (active) => {
      await deleteAutoCommit();
      if (active()) auto.value = {};
    }, '自动提交配置已移除');
  onMounted(() => load());
  onBeforeUnmount(() => {
    generation++;
    value.value = undefined;
    auto.value = {};
  });
</script>
