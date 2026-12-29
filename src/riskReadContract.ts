export type RiskAlert = Readonly<{
  type: 'DECLINED_TRANSACTION' | 'HIGH_VALUE_TRANSACTION'
  severity: 'MEDIUM' | 'HIGH'
  transactionId: string // Provider reference; never a local CardTransaction id.
  cardId: string
  amountMinor: string
  currency: string
  occurredAt: string
}>
export type RiskSnapshot = Readonly<{
  generatedAt: string
  summary: Readonly<Record<'transactionCount' | 'declinedCount' | 'declineRate' | 'highValueCount' | 'highValueThresholdMinor' | 'frozenCards' | 'openAlerts', number | string>>
  alerts: readonly RiskAlert[]
}>
const exact = (value: unknown, keys: readonly string[]): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
  && Object.getPrototypeOf(value) === Object.prototype && Object.keys(value).sort().join(',') === [...keys].sort().join(',')
  && Object.values(Object.getOwnPropertyDescriptors(value)).every(d => 'value' in d)
const date = (value: unknown): value is string => typeof value === 'string' && value.length <= 32 && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const fail = (): never => { throw Error('风险摘要或告警与现有公开合同不匹配；不会以空表替代失败。') }
export function parseRiskSnapshot(value: unknown): RiskSnapshot {
  if (!exact(value, ['generatedAt', 'summary', 'alerts']) || !date(value.generatedAt)
    || !exact(value.summary, ['transactionCount', 'declinedCount', 'declineRate', 'highValueCount', 'highValueThresholdMinor', 'frozenCards', 'openAlerts'])
    || !Array.isArray(value.alerts) || value.alerts.length > 30) return fail()
  const summary = value.summary
  if (!count(summary.transactionCount) || summary.transactionCount > 1000 || !count(summary.declinedCount) || summary.declinedCount > summary.transactionCount
    || !count(summary.highValueCount) || summary.highValueCount > summary.transactionCount || !count(summary.frozenCards)
    || !count(summary.openAlerts) || summary.openAlerts !== value.alerts.length
    || typeof summary.declineRate !== 'number' || !Number.isFinite(summary.declineRate) || summary.declineRate < 0 || summary.declineRate > 100
    || typeof summary.highValueThresholdMinor !== 'string' || !/^[1-9][0-9]{0,9}$/.test(summary.highValueThresholdMinor) || BigInt(summary.highValueThresholdMinor) > 1_000_000_000n) return fail()
  const alerts = value.alerts.map((row): RiskAlert => {
    if (!exact(row, ['type', 'severity', 'transactionId', 'cardId', 'amountMinor', 'currency', 'occurredAt'])
      || !['DECLINED_TRANSACTION', 'HIGH_VALUE_TRANSACTION'].includes(String(row.type)) || !['MEDIUM', 'HIGH'].includes(String(row.severity))
      || typeof row.transactionId !== 'string' || !row.transactionId || row.transactionId.length > 256
      || typeof row.cardId !== 'string' || !/^[A-Za-z0-9._:-]{2,128}$/.test(row.cardId)
      || typeof row.amountMinor !== 'string' || !/^-?[0-9]{1,36}$/.test(row.amountMinor)
      || typeof row.currency !== 'string' || !/^[A-Z]{3}$/.test(row.currency) || !date(row.occurredAt)) return fail()
    return Object.freeze({ ...row }) as RiskAlert
  })
  return Object.freeze({ generatedAt: value.generatedAt, summary: Object.freeze({ ...summary }), alerts: Object.freeze(alerts) }) as RiskSnapshot
}
