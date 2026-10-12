export function scriptTestArguments(values: Record<string, any>, now = Date.now()) {
  return Object.fromEntries(
    Object.entries(values).map(([name, entry]) => {
      if (entry.type === 'TS_ROLLING') {
        if (!entry.values?.length || entry.values.some((v) => !Number.isFinite(v.ts) || !Number.isFinite(v.value)))
          throw new Error('滚动测试值需至少一个时间戳和数值');
        if (
          !Number.isFinite(entry.startTs) ||
          !Number.isFinite(entry.endTs) ||
          entry.startTs > entry.endTs ||
          entry.values.some((v) => v.ts < entry.startTs || v.ts > entry.endTs)
        )
          throw new Error('滚动测试时间窗无效');
        return [
          name,
          { type: 'TS_ROLLING', timeWindow: { startTs: entry.startTs, endTs: entry.endTs }, values: entry.values },
        ];
      }
      let value = entry.value;
      if (entry.valueType === 'JSON') {
        try {
          value = JSON.parse(value);
        } catch {
          throw new Error('测试 JSON 格式无效');
        }
      }
      return [name, { type: 'SINGLE_VALUE', ts: now, value }];
    }),
  );
}
