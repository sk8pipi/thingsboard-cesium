<template>
  <Modal :open="open" title="规则链管理" :confirm-loading="busy" @cancel="close" @ok="submit" width="720px">
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <Select v-model:value="action" style="width: 100%" :options="options" :disabled="busy" @change="resetAction" />
    <Input
      v-if="['clone', 'default', 'import'].includes(action)"
      v-model:value="name"
      placeholder="规则链名称（单链导入可重命名）"
      class="my-3"
    />
    <template v-if="action === 'import'">
      <input type="file" accept=".json,application/json" @change="readFile" />
      <p>{{ summary }}</p>
      <Checkbox v-if="bundle?.ruleChains" v-model:checked="overwrite">覆盖同名链（批量导入）</Checkbox>
      <Alert
        message="导入可能部分成功。错误时保留结果，请先检查列表再重试。文件可能包含节点凭证，请妥善保管。"
        type="warning"
      />
      <pre v-if="results" class="max-h-60 overflow-auto">{{ results }}</pre>
    </template>
    <InputNumber v-if="action === 'exportAll'" v-model:value="limit" :min="1" :max="10000" class="my-3" />
    <template v-if="action === 'edge'">
      <Select
        v-model:value="edgeId"
        :options="edges"
        show-search
        :filter-option="false"
        @search="loadEdges"
        placeholder="搜索边缘实例"
        style="width: 100%"
        class="my-3"
      />
      <Checkbox v-model:checked="assign">分配（取消勾选为解除分配）</Checkbox>
    </template>
    <p v-if="['export', 'exportAll'].includes(action)">导出文件包含节点配置，可能包含外部服务凭证。</p>
  </Modal>
</template>
<script setup lang="ts">
  import { ref, computed, watch, onBeforeUnmount } from 'vue';
  import { Modal, Input, Select, Alert, Checkbox, InputNumber, message } from 'ant-design-vue';
  import { defHttp } from '/@/utils/http/axios';
  import {
    getRuleChainById,
    getRuleChainMetaData,
    saveRuleChain,
    saveRuleChainMetaData,
    setDefaultRuleChain,
    exportRuleChains,
    importRuleChains,
    assignRuleChainToEdge,
  } from '/@/api/tb/ruleChain';
  import { freshRuleChainExport, validateRuleMetadata, cloneDraft } from '/@/utils/tb/ruleGraph';
  import { downloadText } from '/@/utils/tb/download';
  const props = defineProps<{ open: boolean; record?: any; initialAction?: string }>();
  const emit = defineEmits(['update:open', 'success']);
  const action = ref('import'),
    name = ref(''),
    busy = ref(false),
    error = ref(''),
    summary = ref('');
  const bundle = ref<any>(),
    overwrite = ref(false),
    results = ref(''),
    limit = ref(100),
    edgeId = ref<string>(),
    assign = ref(true);
  const edges = ref<any[]>([]);
  let generation = 0,
    search = 0,
    fileGeneration = 0;
  onBeforeUnmount(() => {
    generation++;
    bundle.value = undefined;
  });
  const options = computed(() =>
    props.record?.id
      ? [
          { value: 'clone', label: '克隆规则链' },
          { value: 'export', label: '导出此规则链' },
          ...(props.record.type === 'EDGE' ? [{ value: 'edge', label: '分配到边缘实例' }] : []),
        ]
      : [
          { value: 'import', label: '导入单链或批量文件' },
          { value: 'default', label: '创建默认设备规则链模板' },
          { value: 'exportAll', label: '导出租户规则链' },
        ],
  );
  watch(
    () => props.open,
    (open) => {
      generation++;
      busy.value = false;
      if (open) {
        action.value = props.initialAction || options.value[0].value;
        name.value = props.record?.name ? `${props.record.name} 副本` : '';
        resetAction();
      }
    },
  );
  function close() {
    if (!busy.value) {
      generation++;
      bundle.value = undefined;
      emit('update:open', false);
    }
  }
  function resetAction() {
    fileGeneration++;
    error.value = '';
    summary.value = '';
    bundle.value = undefined;
    results.value = '';
    overwrite.value = false;
    edgeId.value = undefined;
    if (action.value === 'edge') loadEdges('');
  }
  async function loadEdges(textSearch: string) {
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
      if (current === generation) error.value = '边缘实例加载失败';
    }
  }
  async function readFile(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const current = generation,
      ticket = ++fileGeneration;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('文件不能超过 10MB');
      const data = JSON.parse(await file.text());
      if (current !== generation || ticket !== fileGeneration) return;
      if (data.ruleChain) freshRuleChainExport(data);
      else if (!Array.isArray(data.ruleChains) || !Array.isArray(data.metadata)) throw new Error('文件结构不受支持');
      else data.metadata.forEach(validateRuleMetadata);
      bundle.value = data;
      summary.value = data.ruleChain ? `单链：${data.ruleChain.name}` : `${data.ruleChains.length} 条规则链`;
      error.value = '';
    } catch (e: any) {
      if (current === generation && ticket === fileGeneration) {
        bundle.value = undefined;
        error.value = e?.response ? '操作失败，请检查权限、格式或版本；导入可能部分完成，请先检查列表' : e.message;
      }
    }
  }
  async function submit() {
    if (busy.value) return;
    const current = generation;
    const requestedName = name.value;
    const requestedBundle = cloneDraft(bundle.value);
    busy.value = true;
    error.value = '';
    try {
      const id = props.record?.id?.id;
      if (action.value === 'export' || action.value === 'clone') {
        const [ruleChain, metadata] = await Promise.all([getRuleChainById(id), getRuleChainMetaData(id)]);
        if (current !== generation) return;
        if (action.value === 'export')
          downloadText(JSON.stringify({ ruleChain, metadata }, null, 2), 'rule-chain.json');
        else await createSingle({ ruleChain, metadata }, requestedName, current);
      } else if (action.value === 'default') {
        if (!name.value.trim()) throw new Error('请输入名称');
        await setDefaultRuleChain(name.value.trim());
      } else if (action.value === 'exportAll') {
        const exported = await exportRuleChains(limit.value);
        if (current !== generation) return;
        downloadText(JSON.stringify(exported, null, 2), 'rule-chains.json');
      } else if (action.value === 'edge') {
        if (!edgeId.value) throw new Error('请选择边缘实例');
        await assignRuleChainToEdge(edgeId.value, id, assign.value);
      } else {
        if (!requestedBundle) throw new Error('请选择有效文件');
        if (requestedBundle.ruleChain) await createSingle(requestedBundle, requestedName, current);
        else {
          const response = await importRuleChains(requestedBundle, overwrite.value);
          if (current !== generation) return;
          results.value = response
            .map((r) => `${r.ruleChainName}: ${r.error ? '失败' : r.updated ? '已更新' : '已创建'}`)
            .join('\n');
          emit('success');
          if (response.some((r) => r.error)) throw new Error('部分规则链导入失败，请检查结果和列表');
        }
      }
      if (current !== generation) return;
      message.success('操作完成');
      emit('success');
      emit('update:open', false);
    } catch (e: any) {
      if (current === generation)
        error.value = e?.response ? '操作失败；如为导入，请先检查列表中的部分结果' : e.message || '操作失败';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  async function createSingle(data: any, requestedName: string, current: number) {
    const draft = freshRuleChainExport(data, requestedName || undefined);
    const chain = await saveRuleChain(draft.ruleChain);
    if (current !== generation) return;
    try {
      const metadata = await getRuleChainMetaData(chain.id.id);
      if (current !== generation) return;
      await saveRuleChainMetaData({ ...draft.metadata, ruleChainId: chain.id, version: metadata.version });
    } catch {
      if (current !== generation) return;
      emit('success');
      throw new Error(`已创建“${chain.name}”，节点保存失败。请打开该链处理，避免重复导入。`);
    }
  }
</script>
