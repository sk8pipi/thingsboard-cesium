<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <Tabs v-model:active-key="tab" @change="load(1)">
      <Tabs.TabPane key="clients" tab="OAuth2 客户端" />
      <Tabs.TabPane v-if="isSys" key="domains" tab="域名与登录入口" />
    </Tabs>
    <div class="flex gap-3 mb-3"
      ><Button type="primary" :disabled="busy" @click="edit()">新建{{ tab === 'clients' ? '客户端' : '域名' }}</Button
      ><Input v-model:value="search" placeholder="搜索" @press-enter="load(1)" /><Button
        :loading="loading"
        @click="load(1)"
        >查询</Button
      ></div
    >
    <Table :data-source="items" :columns="columns" :pagination="false" :loading="loading" row-key="id.id">
      <template #bodyCell="{ column, record }"
        ><template v-if="column.key === 'actions'"
          ><Button size="small" :disabled="busy" @click="edit(record.id.id)">编辑</Button
          ><Popconfirm title="确认删除？关联的登录入口可能不可用。" @confirm="remove(record.id.id)"
            ><Button size="small" danger :disabled="busy">删除</Button></Popconfirm
          ></template
        ></template
      >
    </Table>
    <Pagination :current="page" :total="total" :page-size="10" :show-size-changer="false" class="my-3" @change="load" />
    <Modal
      :open="open"
      :title="tab === 'clients' ? 'OAuth2 客户端' : '域名配置'"
      :width="800"
      :confirm-loading="busy"
      :mask-closable="false"
      :closable="!busy"
      :keyboard="!busy"
      @ok="save"
      @cancel="cancel"
    >
      <Alert v-if="formError" :message="formError" type="error" />
      <template v-if="draft && tab === 'clients'">
        <Select
          placeholder="应用身份源模板（新建）"
          :disabled="busy || !!draft.id"
          :options="templates.map((t, i) => ({ value: i, label: t.name || t.providerId }))"
          class="w-full my-3"
          @change="applyTemplate"
        />
        <p>身份源回调地址应使用 ThingsBoard 的 {{ callbackPath }}；域名管理员需关联此客户端后，网页登录才显示入口。</p>
        <SchemaFields :value="draft" :schema="clientSchema" :disabled="busy" />
      </template>
      <template v-if="draft && tab === 'domains'">
        <p>域名格式：hostname[:port]，不包含协议或路径。请使用浏览器访问 Vue 的实际域名。</p>
        <Input v-model:value="draft.name" :disabled="busy" placeholder="例如 iot.example.com" />
        <Checkbox v-model:checked="draft.oauth2Enabled" :disabled="busy" class="my-3">允许 OAuth2 登录</Checkbox>
        <Checkbox v-model:checked="draft.propagateToEdge" :disabled="busy" class="my-3 ml-3">同步到边缘</Checkbox>
        <Select
          v-model:value="selectedClients"
          mode="multiple"
          :disabled="busy"
          :options="clientOptions"
          placeholder="关联客户端（清空表示解除全部关联）"
          class="w-full"
        />
      </template>
    </Modal>
  </div>
</template>
<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { cloneDeep } from 'lodash-es';
  import {
    Alert,
    Button,
    Checkbox,
    Input,
    Modal,
    Pagination,
    Popconfirm,
    Select,
    Table,
    Tabs,
    message,
  } from 'ant-design-vue';
  import { useUserStore } from '/@/store/modules/user';
  import SchemaFields from '../components/SchemaFields.vue';
  import { newOAuthClient, oauthClientSchema } from '/@/utils/tb/authSchemas';
  import { validateSchema } from '/@/utils/tb/schema';
  import {
    deleteDomain,
    deleteOAuthClient,
    getDomain,
    getDomains,
    getOAuthCallbackPath,
    getOAuthClient,
    getOAuthClients,
    getOAuthTemplates,
    saveDomain,
    saveOAuthClient,
    updateDomainClients,
  } from '/@/api/tb/oauth2';
  const user = useUserStore();
  const isSys = computed(() => user.getAuthority === 'SYS_ADMIN');
  const tab = ref('clients');
  const page = ref(1);
  const total = ref(0);
  const search = ref('');
  const items = ref<any[]>([]);
  const loading = ref(false);
  const busy = ref(false);
  const open = ref(false);
  const draft = ref<any>();
  const error = ref('');
  const formError = ref('');
  const templates = ref<any[]>([]);
  const callbackPath = ref('/login/oauth2/code/');
  const selectedClients = ref<string[]>([]);
  const clientOptions = ref<{ label: string; value: string }[]>([]);
  let epoch = 0;
  let formEpoch = 0;
  const columns = computed(() => [
    { title: tab.value === 'clients' ? '名称' : '域名', dataIndex: tab.value === 'clients' ? 'title' : 'name' },
    { title: '操作', key: 'actions' },
  ]);
  const clientSchema = computed(() => {
    const s = cloneDeep(oauthClientSchema);
    if (!isSys.value) s.platforms.item!.options = ['ANDROID', 'IOS'];
    if (draft.value?.mapperConfig?.type === 'GITHUB')
      s.mapperConfig.fields!.basic.fields!.emailAttributeKey.required = false;
    return s;
  });
  async function load(next = page.value) {
    const current = ++epoch;
    page.value = next;
    loading.value = true;
    error.value = '';
    try {
      const query = {
        page: next - 1,
        pageSize: 10,
        textSearch: search.value,
        sortProperty: tab.value === 'clients' ? 'title' : 'name',
        sortOrder: 'ASC' as const,
      };
      const result = await (tab.value === 'clients' ? getOAuthClients(query) : getDomains(query));
      if (current === epoch) {
        items.value = result.data;
        total.value = result.totalElements;
      }
    } catch {
      if (current === epoch) error.value = '配置加载失败';
    } finally {
      if (current === epoch) loading.value = false;
    }
  }
  onMounted(async () => {
    load(1);
    const current = epoch;
    try {
      const [list, path] = await Promise.all([getOAuthTemplates(), getOAuthCallbackPath()]);
      if (current === epoch) {
        templates.value = list;
        callbackPath.value = path;
      }
    } catch {
      error.value = '身份源模板或回调路径加载失败';
    }
  });
  onBeforeUnmount(() => {
    epoch++;
    formEpoch++;
    draft.value = undefined;
  });
  watch(
    () => [user.getUserInfo?.id?.id, user.getAuthority],
    () => {
      epoch++;
      formEpoch++;
      open.value = false;
      draft.value = undefined;
      selectedClients.value = [];
      items.value = [];
      error.value = '';
    },
  );
  watch(tab, () => {
    formEpoch++;
    open.value = false;
    draft.value = undefined;
    selectedClients.value = [];
  });
  function cancel() {
    if (busy.value) return;
    formEpoch++;
    open.value = false;
    draft.value = undefined;
    selectedClients.value = [];
    formError.value = '';
  }
  async function edit(id?: string) {
    if (busy.value) return;
    const current = ++formEpoch;
    busy.value = true;
    formError.value = '';
    draft.value = undefined;
    open.value = true;
    try {
      const value = id
        ? await (tab.value === 'clients' ? getOAuthClient(id) : getDomain(id))
        : tab.value === 'clients'
          ? newOAuthClient()
          : { name: '', oauth2Enabled: false, propagateToEdge: false };
      if (current !== formEpoch) return;
      if (!id && tab.value === 'clients' && !isSys.value) value.platforms = ['ANDROID'];
      if (tab.value === 'domains') {
        const choices: { label: string; value: string }[] = [];
        let n = 0;
        let more = true;
        while (more) {
          const result = await getOAuthClients({ page: n++, pageSize: 100, sortProperty: 'title', sortOrder: 'ASC' });
          choices.push(...result.data.map((c) => ({ label: c.title, value: c.id.id })));
          more = result.hasNext;
          if (current !== formEpoch) return;
        }
        clientOptions.value = choices;
        selectedClients.value = (value.oauth2ClientInfos || []).map((c) => c.id.id);
      }
      draft.value = cloneDeep(value);
    } catch {
      if (current === formEpoch) formError.value = '配置读取失败';
    } finally {
      busy.value = false;
    }
  }
  function applyTemplate(index: any) {
    if (draft.value?.id) return;
    const template = templates.value[index];
    if (!template) return;
    const keys = [
      'authorizationUri',
      'accessTokenUri',
      'userInfoUri',
      'jwkSetUri',
      'userNameAttributeName',
      'clientAuthenticationMethod',
      'scope',
      'loginButtonLabel',
      'loginButtonIcon',
    ];
    for (const key of keys) if (template[key] !== undefined) draft.value[key] = cloneDeep(template[key]);
    if (template.mapperConfig)
      draft.value.mapperConfig = { ...draft.value.mapperConfig, ...cloneDeep(template.mapperConfig) };
  }
  async function save() {
    if (busy.value || !draft.value) return;
    formError.value = '';
    const value = cloneDeep(draft.value);
    if (tab.value === 'clients') {
      const errors = validateSchema(value, clientSchema.value);
      if (!value.scope?.length || !value.platforms?.length) errors.push('Scope 和平台至少选择一项');
      if (new Set(value.platforms).size !== value.platforms.length) errors.push('平台不能重复');
      for (const key of ['authorizationUri', 'accessTokenUri', 'userInfoUri', 'jwkSetUri']) {
        if (!value[key]) continue;
        try {
          if (!['http:', 'https:'].includes(new URL(value[key]).protocol)) throw new Error();
        } catch {
          errors.push(`${key}必须为 HTTP(S) URL`);
        }
      }
      if (errors.length) {
        formError.value = errors.join('；');
        return;
      }
      if (value.mapperConfig.type === 'GITHUB') value.mapperConfig.basic.emailAttributeKey = null;
    } else if (!/^[^\s/:?#]+(?::[0-9]{1,5})?$/.test(value.name || '')) {
      formError.value = '请输入 hostname[:port] 格式域名';
      return;
    }
    busy.value = true;
    const current = formEpoch;
    const selected = [...selectedClients.value];
    try {
      if (tab.value === 'clients') await saveOAuthClient(value);
      else {
        delete value.oauth2ClientInfos;
        const saved = await saveDomain(value, selected);
        if (current !== formEpoch) return;
        await updateDomainClients(saved.id.id, selected);
      }
      if (current === formEpoch) {
        open.value = false;
        draft.value = undefined;
        message.success('配置已保存');
        await load();
      }
    } catch {
      if (current === formEpoch) formError.value = '保存失败，请检查配置、权限并重新加载确认状态';
    } finally {
      busy.value = false;
    }
  }
  async function remove(id: string) {
    if (busy.value) return;
    busy.value = true;
    try {
      await (tab.value === 'clients' ? deleteOAuthClient(id) : deleteDomain(id));
      await load();
    } catch {
      error.value = '删除失败';
    } finally {
      busy.value = false;
    }
  }
</script>
