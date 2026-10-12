<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <Alert
      v-if="configured === false"
      message="尚未配置实体版本控制仓库，请先在“仓库与自动提交”中填写仓库信息并保存。"
      type="info"
      class="mb-3"
    />
    <Button :loading="checkingRepository" class="mb-3" @click="refreshRepository">重新检查仓库</Button>
    <Tabs v-model:active-key="activeTab" :destroy-inactive-tab-pane="true">
      <Tabs.TabPane key="history" tab="实体版本与恢复">
        <div class="flex gap-2 my-3">
          <Select
            v-model:value="branch"
            :options="branches.map((b) => ({ value: b.name, label: b.name + (b.default ? '（默认）' : '') }))"
            style="width: 220px"
            :disabled="configured !== true || checkingRepository"
          />
          <Select
            v-model:value="entityType"
            :options="vcTypes.map((t) => ({ value: t, label: t }))"
            allow-clear
            placeholder="全部实体类型"
            style="width: 200px"
          />
          <Input v-model:value="externalId" placeholder="外部UUID（可选，需选类型）" />
          <Input v-model:value="search" placeholder="版本搜索" @press-enter="load(1)" />
          <Button :loading="loading" :disabled="configured !== true || checkingRepository" @click="load(1)"
            >查询版本</Button
          >
          <Button :disabled="configured !== true || checkingRepository" @click="newCreate">保存新版本</Button>
        </div>
        <Table :data-source="versions" :columns="columns" row-key="id" :pagination="false" :loading="loading">
          <template #bodyCell="{ column, record }">
            <span v-if="column.key === 'time'">{{ new Date(record.timestamp).toLocaleString() }}</span>
            <template v-if="column.key === 'actions'"
              ><Button size="small" @click="showDirectory(record.id)">实体目录</Button
              ><Button size="small" @click="restoreVersion(record.id)">恢复</Button
              ><Button size="small" @click="openDiff(record.id)">比较实体</Button></template
            >
          </template>
        </Table>
        <Pagination
          class="my-3"
          :current="page"
          :page-size="20"
          :total="total"
          :show-size-changer="false"
          @change="load"
        />
      </Tabs.TabPane>
      <Tabs.TabPane key="settings" tab="仓库与自动提交"><Settings @changed="refreshRepository" /></Tabs.TabPane>
      <Tabs.TabPane key="job" tab="请求状态">
        <p>关闭页面或停止查询仅停止本地轮询，后台操作可能继续。状态超时或读取失败不表示操作未发生，请先核对结果。</p>
        <Select
          :value="restoreJob ? 'restore' : 'create'"
          @change="restoreJob = $event === 'restore'"
          :options="[
            { value: 'create', label: '保存版本' },
            { value: 'restore', label: '恢复实体' },
          ]"
          :disabled="polling || starting"
          style="width: 180px"
        />
        <Input v-model:value="requestId" :disabled="polling || starting" placeholder="请求UUID" class="my-3" />
        <Button :disabled="polling || starting || !requestId" @click="resume">查询/继续查询</Button
        ><Button :disabled="!polling" class="mx-3" @click="stop">停止本地查询</Button>
        <Popconfirm
          title="确认已核对后台结果并清除本地请求跟踪？此操作不会取消后台任务，也不会重新发送请求。请先记录请求UUID。"
          @confirm="clearTracking"
          ><Button :disabled="polling || starting || !requestId" danger>清除本地跟踪</Button></Popconfirm
        >
        <p v-if="requestId" class="my-3"
          >请求：{{ requestId }}；{{ polling ? '查询中' : result?.done ? '已结束' : '状态未确认' }}</p
        >
        <Alert v-if="jobError" :message="jobError" type="error" />
        <Alert
          v-if="result?.error"
          message="后台请求报告错误，请核对实体/版本结果和后端日志，避免重复执行。"
          type="error"
        />
        <p v-if="result?.version"
          >版本：{{ result.version.name }}（{{ result.version.id }}），新增{{ result.added }}、修改{{
            result.modified
          }}、移除{{ result.removed }}</p
        >
        <Table
          v-if="Array.isArray(result?.result)"
          :data-source="result.result"
          :columns="resultColumns"
          row-key="entityType"
          :pagination="false"
        />
      </Tabs.TabPane>
    </Tabs>
    <Modal
      :open="requestOpen"
      :title="restoreDraft ? '恢复版本' : '保存版本'"
      :width="1000"
      :closable="!starting"
      :keyboard="!starting"
      :mask-closable="false"
      :footer="null"
      @cancel="closeRequest"
    >
      <Alert v-if="formError" :message="formError" type="error" />
      <Alert
        v-if="restoreDraft"
        type="warning"
        message="恢复会新建/覆盖业务实体，若选删除其他实体会删除版本以外的记录。请先备份并核对范围。"
      />
      <RequestForm v-if="draft" :value="draft" :restore="restoreDraft" :disabled="starting" />
      <Popconfirm
        :title="restoreDraft ? '按当前范围恢复版本？这会修改业务数据。' : '将当前配置保存到远程仓库？'"
        @confirm="start"
      >
        <Button type="primary" class="my-3" :loading="starting">{{ restoreDraft ? '恢复实体' : '保存版本' }}</Button>
      </Popconfirm>
    </Modal>
    <Modal :open="directoryOpen" title="版本内实体" :width="1000" :footer="null" @cancel="closeDirectory">
      <Alert v-if="directoryError" :message="directoryError" type="error" />
      <Table
        :data-source="directory"
        :columns="directoryColumns"
        :loading="directoryLoading"
        :pagination="{ pageSize: 20 }"
      >
        <template #bodyCell="{ column, record }"
          ><Button v-if="column.key === 'actions'" size="small" @click="restoreEntity(record.externalId)"
            >恢复此实体</Button
          ></template
        >
      </Table>
    </Modal>
    <Modal :open="diffOpen" title="当前实体与版本比较" :width="1100" :footer="null" @cancel="closeDiff">
      <p>比较结果可能包含凭证或敏感配置，默认隐藏，仅在需要时显式显示。</p>
      <SchemaFields :value="diffEntity" :schema="diffSchema" />
      <Button :loading="diffLoading" class="my-3" @click="compare">比较</Button>
      <Alert v-if="diffError" :message="diffError" type="error" />
      <div class="grid grid-cols-2 gap-3"
        ><div><p>当前</p><SecretTextArea :value="diffCurrent" :disabled="true" /></div
        ><div><p>版本</p><SecretTextArea :value="diffOther" :disabled="true" /></div
      ></div>
    </Modal>
  </div>
</template>
<script setup lang="ts">
  import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
  import { Alert, Button, Input, Select, Tabs, Table, Pagination, Modal, Popconfirm } from 'ant-design-vue';
  import {
    vcBranches,
    vcVersions,
    vcEntities,
    vcDiff,
    vcCreate,
    vcRestore,
    vcStatus,
    repositoryInfo,
  } from '/@/api/tb/versionControl';
  import { vcTypes, validateVcRequest, uuidPattern } from '/@/utils/tb/versionControl';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { validateSchema, type Schema } from '/@/utils/tb/schema';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import SecretTextArea from '/@/views/tb/components/SecretTextArea.vue';
  import Settings from './settings.vue';
  import RequestForm from './requestForm.vue';
  const error = ref(''),
    activeTab = ref('history'),
    configured = ref<boolean>(),
    checkingRepository = ref(false),
    branches = ref<any[]>([]),
    branch = ref(''),
    entityType = ref<string>(),
    externalId = ref(''),
    search = ref(''),
    versions = ref<any[]>([]),
    page = ref(1),
    total = ref(0),
    loading = ref(false),
    requestOpen = ref(false),
    draft = ref<any>(),
    restoreDraft = ref(false),
    starting = ref(false),
    formError = ref(''),
    requestId = ref(''),
    restoreJob = ref(false),
    polling = ref(false),
    result = ref<any>(),
    jobError = ref(''),
    directoryOpen = ref(false),
    directory = ref<any[]>([]),
    directoryLoading = ref(false),
    directoryError = ref(''),
    diffOpen = ref(false),
    diffEntity = ref<any>({ entityType: 'DEVICE', id: '' }),
    diffCurrent = ref(''),
    diffOther = ref(''),
    diffLoading = ref(false),
    diffError = ref('');
  let generation = 0,
    repositoryQuery = 0,
    query = 0,
    editor = 0,
    pollQuery = 0,
    directoryQuery = 0,
    diffQuery = 0,
    selectedVersion = '',
    diffVersion = '',
    timer: ReturnType<typeof setTimeout> | undefined;
  const columns = [
      { title: '时间', key: 'time' },
      { title: '说明', dataIndex: 'name' },
      { title: '作者', dataIndex: 'author' },
      { title: '版本', dataIndex: 'id' },
      { title: '操作', key: 'actions' },
    ],
    resultColumns = [
      { title: '类型', dataIndex: 'entityType' },
      { title: '创建', dataIndex: 'created' },
      { title: '更新', dataIndex: 'updated' },
      { title: '删除', dataIndex: 'deleted' },
    ],
    directoryColumns = [
      { title: '类型', dataIndex: ['externalId', 'entityType'] },
      { title: '外部UUID', dataIndex: ['externalId', 'id'] },
      { title: '名称', dataIndex: 'name' },
      { title: '操作', key: 'actions' },
    ];
  const diffSchema: Schema = {
    entityType: { label: '平台实体类型', options: vcTypes, required: true },
    id: { label: '平台实体UUID（非外部UUID）', required: true, pattern: uuidPattern },
  };
  async function load(next = page.value) {
    if (configured.value !== true) return;
    if (!branch.value) {
      error.value = '请选择分支或先配置仓库';
      return;
    }
    if (externalId.value && (!entityType.value || !new RegExp(uuidPattern).test(externalId.value))) {
      error.value = '按单实体查历史时须选择类型及有效外部UUID';
      return;
    }
    const current = generation,
      ticket = ++query;
    loading.value = true;
    error.value = '';
    page.value = next;
    try {
      const data = await vcVersions(
        { page: next - 1, pageSize: 20, textSearch: search.value, sortProperty: 'timestamp', sortOrder: 'DESC' },
        branch.value,
        entityType.value,
        externalId.value || undefined,
      );
      if (current !== generation || ticket !== query) return;
      versions.value = data.data;
      total.value = data.totalElements;
    } catch {
      if (current === generation && ticket === query) error.value = '版本目录读取失败，请检查仓库配置和访问权限';
    } finally {
      if (current === generation && ticket === query) loading.value = false;
    }
  }
  function newCreate() {
    if (starting.value || configured.value !== true || checkingRepository.value) return;
    editor++;
    restoreDraft.value = false;
    formError.value = '';
    draft.value = {
      type: 'COMPLEX',
      branch: branch.value,
      versionName: '',
      syncStrategy: 'MERGE',
      entityTypes: {
        DEVICE: {
          allEntities: true,
          entityIds: [],
          saveRelations: true,
          saveAttributes: true,
          saveCredentials: true,
          saveCalculatedFields: true,
        },
      },
    };
    requestOpen.value = true;
  }
  function restoreVersion(version: string) {
    if (starting.value) return;
    editor++;
    restoreDraft.value = true;
    formError.value = '';
    draft.value = { type: 'ENTITY_TYPE', versionId: version, rollbackOnError: true, entityTypes: {} };
    requestOpen.value = true;
  }
  function restoreEntity(entity: any) {
    restoreVersion(selectedVersion);
    draft.value = {
      type: 'SINGLE_ENTITY',
      versionId: selectedVersion,
      externalEntityId: cloneDraft(entity),
      config: { loadRelations: false, loadAttributes: false, loadCredentials: false, loadCalculatedFields: false },
    };
    closeDirectory();
  }
  function closeRequest() {
    if (starting.value) return;
    editor++;
    requestOpen.value = false;
    draft.value = undefined;
  }
  async function start() {
    if (starting.value || !draft.value) return;
    if (configured.value !== true || checkingRepository.value) {
      formError.value = '请先配置仓库并完成状态检查';
      return;
    }
    if (requestId.value && !result.value?.done) {
      formError.value = '已有状态未确认的请求，请先在请求状态页核对结果；不可自动重发。';
      return;
    }
    const data = cloneDraft(draft.value);
    try {
      validateVcRequest(data, restoreDraft.value);
    } catch (e) {
      formError.value = (e as Error).message;
      return;
    }
    const current = generation,
      ticket = editor,
      restoring = restoreDraft.value;
    starting.value = true;
    formError.value = '';
    try {
      const id = await (restoring ? vcRestore(data) : vcCreate(data));
      if (current !== generation || ticket !== editor) return;
      requestId.value = id;
      restoreJob.value = restoring;
      result.value = undefined;
      jobError.value = '';
      requestOpen.value = false;
      draft.value = undefined;
      resume();
    } catch {
      if (current === generation && ticket === editor)
        formError.value = '请求发送失败，可能已被后端接收。请先核对版本/实体结果，再决定是否重试。';
    } finally {
      if (current === generation && ticket === editor) starting.value = false;
    }
  }
  function stop() {
    pollQuery++;
    if (timer) clearTimeout(timer);
    timer = undefined;
    polling.value = false;
  }
  function clearTracking() {
    if (polling.value || starting.value) return;
    stop();
    requestId.value = '';
    result.value = undefined;
    jobError.value = '';
  }
  watch(
    [requestId, restoreJob],
    () => {
      stop();
      result.value = undefined;
      jobError.value = '';
    },
    { flush: 'sync' },
  );
  function resume() {
    if (!new RegExp(uuidPattern).test(requestId.value)) {
      jobError.value = '请求UUID无效';
      return;
    }
    stop();
    polling.value = true;
    jobError.value = '';
    const ticket = pollQuery,
      id = requestId.value,
      restoring = restoreJob.value;
    poll(ticket, id, restoring, Date.now());
  }
  async function poll(ticket: number, id: string, restoring: boolean, started: number) {
    try {
      const data = await vcStatus(id, restoring);
      if (ticket !== pollQuery) return;
      result.value = data;
      if (data.done) {
        polling.value = false;
        load();
        return;
      }
      if (Date.now() - started > 10 * 60 * 1000) {
        polling.value = false;
        jobError.value = '已停止连续查询，后台状态仍未确认；可以继续查询。';
        return;
      }
      timer = setTimeout(() => poll(ticket, id, restoring, started), 2000);
    } catch {
      if (ticket === pollQuery) {
        polling.value = false;
        jobError.value = '状态读取失败或请求状态已过期，后台操作可能仍执行。请核对结果，禁止自动重发。';
      }
    }
  }
  async function showDirectory(version: string) {
    selectedVersion = version;
    directoryOpen.value = true;
    directory.value = [];
    directoryError.value = '';
    const ticket = ++directoryQuery;
    directoryLoading.value = true;
    try {
      const data = await vcEntities(version);
      if (ticket === directoryQuery) directory.value = data;
    } catch {
      if (ticket === directoryQuery) directoryError.value = '版本实体目录读取失败';
    } finally {
      if (ticket === directoryQuery) directoryLoading.value = false;
    }
  }
  function closeDirectory() {
    directoryQuery++;
    directoryOpen.value = false;
    directory.value = [];
    directoryLoading.value = false;
  }
  function openDiff(version: string) {
    closeDiff();
    diffVersion = version;
    diffOpen.value = true;
    diffEntity.value = { entityType: entityType.value || 'DEVICE', id: '' };
  }
  function closeDiff() {
    diffQuery++;
    diffOpen.value = false;
    diffCurrent.value = '';
    diffOther.value = '';
    diffLoading.value = false;
    diffError.value = '';
  }
  watch(
    () => [diffEntity.value.entityType, diffEntity.value.id],
    () => {
      diffQuery++;
      diffCurrent.value = '';
      diffOther.value = '';
      diffError.value = '';
      diffLoading.value = false;
    },
    { flush: 'sync' },
  );
  async function compare() {
    const errors = validateSchema(diffEntity.value, diffSchema);
    if (errors.length) {
      diffError.value = errors[0];
      return;
    }
    const ticket = ++diffQuery;
    diffLoading.value = true;
    diffError.value = '';
    try {
      const data = await vcDiff(diffVersion, diffEntity.value.entityType, diffEntity.value.id);
      if (ticket !== diffQuery) return;
      diffCurrent.value = JSON.stringify(data.currentVersion, null, 2);
      diffOther.value = JSON.stringify(data.otherVersion, null, 2);
    } catch {
      if (ticket === diffQuery) diffError.value = '版本比较失败，请核对平台实体UUID';
    } finally {
      if (ticket === diffQuery) diffLoading.value = false;
    }
  }
  async function refreshRepository() {
    const current = generation,
      ticket = ++repositoryQuery,
      previousBranch = branch.value;
    query++;
    configured.value = undefined;
    checkingRepository.value = true;
    loading.value = false;
    error.value = '';
    branches.value = [];
    branch.value = '';
    versions.value = [];
    total.value = 0;
    page.value = 1;
    try {
      const info = await repositoryInfo();
      if (current !== generation || ticket !== repositoryQuery) return;
      configured.value = info.configured;
      if (!info.configured) {
        activeTab.value = 'settings';
        closeDirectory();
        closeDiff();
        if (!starting.value) closeRequest();
        return;
      }
      const data = await vcBranches();
      if (current !== generation || ticket !== repositoryQuery) return;
      branches.value = data;
      branch.value =
        data.find((b) => b.name === previousBranch)?.name || data.find((b) => b.default)?.name || data[0]?.name || '';
      await load(1);
    } catch {
      if (current === generation && ticket === repositoryQuery)
        error.value =
          configured.value === true ? '分支读取失败，请检查仓库访问配置' : '仓库状态读取失败，请检查访问权限或重新检查';
    } finally {
      if (current === generation && ticket === repositoryQuery) checkingRepository.value = false;
    }
  }
  onMounted(() => refreshRepository());
  onBeforeUnmount(() => {
    generation++;
    editor++;
    stop();
    closeDirectory();
    closeDiff();
    draft.value = undefined;
  });
</script>
