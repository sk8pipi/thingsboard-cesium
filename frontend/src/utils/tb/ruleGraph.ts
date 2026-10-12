// Keep API data independent of X6 display labels and temporary cell identifiers.
export const cloneDraft = <T>(value: T): T => (value === undefined ? value : JSON.parse(JSON.stringify(value)));
export function cloneRuleNode(value: any) {
  const node = cloneDraft(value);
  for (const key of ['id', 'ruleChainId', 'createdTime', 'version', 'nodeId']) delete node[key];
  return node;
}
export function serializeRuleGraph(original: any, cells: any[], inputId: string) {
  const nodeCells = cells.filter((c) => c.shape === 'rule-chain-node' && c.data?.data);
  const index = new Map(nodeCells.map((c, i) => [c.id, i]));
  const nodes = nodeCells.map((c) => {
    const node = cloneDraft(c.data.data);
    delete node.nodeId;
    if (!node.id?.id || node.id.id.startsWith('draft-')) delete node.id;
    node.additionalInfo = { ...node.additionalInfo, layoutX: c.position.x, layoutY: c.position.y };
    return node;
  });
  const connections: any[] = [];
  let firstNodeIndex: number | null = null;
  for (const edge of cells.filter((c) => c.shape === 'rule-edge')) {
    const source = edge.source?.cell;
    const target = edge.target?.cell;
    if (source === inputId) {
      if (firstNodeIndex !== null) throw new Error('Input 只能连接一个入口节点');
      if (!index.has(target)) throw new Error('入口连接的目标节点不存在');
      firstNodeIndex = index.get(target)!;
      continue;
    }
    if (!index.has(source) || !index.has(target)) throw new Error('存在未完成或无效的连接');
    const labels = edge.data?.labels;
    if (!Array.isArray(labels) || !labels.length || labels.some((s) => typeof s !== 'string' || !s.trim()))
      throw new Error('每条连接必须至少有一个非空标签');
    for (const type of new Set(labels))
      connections.push({ fromIndex: index.get(source), toIndex: index.get(target), type });
  }
  const visited = new Set<number>();
  const stack = new Set<number>();
  function visit(index: number) {
    if (stack.has(index)) throw new Error('规则链内不能有循环连接');
    if (visited.has(index)) return;
    stack.add(index);
    connections.filter((c) => c.fromIndex === index).forEach((c) => visit(c.toIndex));
    stack.delete(index);
    visited.add(index);
  }
  nodes.forEach((_, i) => visit(i));
  // Retain legacy connections and reindex their source by persistent node identity.
  const legacy = (original.ruleChainConnections || []).flatMap((c: any) => {
    const id = original.nodes?.[c.fromIndex]?.id?.id;
    const fromIndex = nodeCells.findIndex((n) => n.data.data.id?.id === id);
    return fromIndex < 0 ? [] : [{ ...cloneDraft(c), fromIndex }];
  });
  return { ...cloneDraft(original), nodes, connections, firstNodeIndex, ruleChainConnections: legacy };
}
export function freshRuleChainExport(bundle: any, name?: string) {
  if (!bundle?.ruleChain || !bundle.metadata || !Array.isArray(bundle.metadata.nodes || []))
    throw new Error('请选择包含 ruleChain 和 metadata 的单链文件');
  const copy = cloneDraft(bundle);
  validateRuleMetadata(copy.metadata);
  for (const key of ['id', 'tenantId', 'createdTime', 'externalId', 'version', 'firstRuleNodeId'])
    delete copy.ruleChain[key];
  copy.ruleChain.root = false;
  if (name) copy.ruleChain.name = name.trim();
  if (!copy.ruleChain.name) throw new Error('规则链名称不能为空');
  delete copy.metadata.ruleChainId;
  delete copy.metadata.version;
  copy.metadata.nodes = (copy.metadata.nodes || []).map(cloneRuleNode);
  return copy;
}

export function validateRuleMetadata(metadata: any) {
  const count = metadata.nodes?.length || 0;
  const validIndex = (i: any) => Number.isInteger(i) && i >= 0 && i < count;
  if (metadata.firstNodeIndex != null && metadata.firstNodeIndex !== -1 && !validIndex(metadata.firstNodeIndex))
    throw new Error('规则链入口索引无效');
  for (const c of metadata.connections || []) {
    if (!validIndex(c.fromIndex) || !validIndex(c.toIndex) || typeof c.type !== 'string' || !c.type.trim())
      throw new Error('规则链连接索引或标签无效');
  }
  const visited = new Set<number>();
  const path = new Set<number>();
  const adjacency = new Map<number, number[]>();
  for (const c of metadata.connections || []) {
    const targets = adjacency.get(c.fromIndex) || [];
    targets.push(c.toIndex);
    adjacency.set(c.fromIndex, targets);
  }
  function visit(index: number) {
    if (path.has(index)) throw new Error('规则链内不能有循环连接');
    if (visited.has(index)) return;
    path.add(index);
    for (const target of adjacency.get(index) || []) visit(target);
    path.delete(index);
    visited.add(index);
  }
  for (let i = 0; i < count; i++) visit(i);
  for (const c of metadata.ruleChainConnections || []) {
    if (!validIndex(c.fromIndex) || !c.targetRuleChainId?.id || typeof c.type !== 'string' || !c.type.trim())
      throw new Error('历史跨链连接无效');
  }
}

export function mergeNodeConfiguration(original: any, edited: any): any {
  if (!edited || Array.isArray(edited) || typeof edited !== 'object') return cloneDraft(edited);
  if (
    !original ||
    typeof original !== 'object' ||
    Array.isArray(original) ||
    (edited.type && original.type !== edited.type)
  )
    return cloneDraft(edited);
  const merged = cloneDraft(original);
  Object.entries(edited).forEach(([key, value]) => {
    merged[key] = mergeNodeConfiguration(original[key], value);
  });
  return merged;
}

export function convertLegacyConnections(metadata: any, defaults: any = {}, configurationVersion = 0) {
  const result = cloneDraft(metadata);
  result.nodes ||= [];
  result.connections ||= [];
  for (const c of result.ruleChainConnections || []) {
    if (!c.targetRuleChainId?.id || !result.nodes[c.fromIndex])
      throw new Error('历史跨链连接无效，请检查源节点和目标链');
    const toIndex = result.nodes.length;
    result.nodes.push({
      name: 'Rule Chain Input',
      type: 'org.thingsboard.rule.engine.flow.TbRuleChainInputNode',
      configuration: { ...cloneDraft(defaults), ruleChainId: c.targetRuleChainId.id },
      configurationVersion,
      singletonMode: false,
      additionalInfo: cloneDraft(c.additionalInfo || {}),
    });
    result.connections.push({ fromIndex: c.fromIndex, toIndex, type: c.type });
  }
  result.ruleChainConnections = [];
  return result;
}
