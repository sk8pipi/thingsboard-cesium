export const apiMetrics = [
  ['传输消息', 'transportMsgCount', 'transportMsgLimit', 'transportApiState'],
  ['传输数据点', 'transportDataPointsCount', 'transportDataPointsLimit', 'transportApiState'],
  ['规则引擎执行', 'ruleEngineExecutionCount', 'ruleEngineExecutionLimit', 'ruleEngineApiState'],
  ['JavaScript执行', 'jsExecutionCount', 'jsExecutionLimit', 'jsExecutionApiState'],
  ['TBEL执行', 'tbelExecutionCount', 'tbelExecutionLimit', 'tbelExecutionApiState'],
  ['存储数据点', 'storageDataPointsCount', 'storageDataPointsLimit', 'dbApiState'],
  ['创建告警', 'createdAlarmsCount', 'createdAlarmsLimit', 'alarmApiState'],
  ['邮件', 'emailCount', 'emailLimit', 'emailApiState'],
  ['短信', 'smsCount', 'smsLimit', 'smsApiState'],
];
export const queueMetrics = ['totalMsgs', 'successfulMsgs', 'failedMsgs', 'timeoutMsgs', 'tmpFailed', 'tmpTimeout'];
export function quotaLabel(value: any) {
  return value === undefined || value === null ? '未知' : Number(value) === 0 ? '无限' : String(value);
}
