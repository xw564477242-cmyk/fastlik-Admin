import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, DEFAULT_API, productionApi, type AdminSession } from './productionApi'
import { runtimeConfig } from './runtimeConfig'
import { adminCardSnapshotSessionScope, parseCardWorkspaceResponse, type AdminCardDetail } from './cardWorkspaceContract'
import { parseRiskSnapshot } from './riskReadContract'

export function riskCardReadError(error: unknown): string {
  if (error instanceof ApiError) {
    const trace = typeof error.traceId === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(error.traceId) ? ` · Trace ${error.traceId}` : ''
    const status = Number.isInteger(error.status) && error.status >= 0 && error.status <= 599 ? error.status : 0
    const category = status === 401 ? '会话已失效' : status === 403 ? '当前会话无关联卡读取权' : status === 404 ? '当前租户范围未找到关联卡' : status === 0 || status === 408 || status >= 500 ? '关联卡服务或网络暂不可用' : '关联卡请求未成功'
    return `${category} · HTTP ${status}${trace}；不重试、不使用其他 ID。`
  }
  if (error instanceof TypeError) return '关联卡网络不可用；不重试、不使用其他 ID。'
  return '关联卡响应合同不匹配；不重试、不使用其他 ID。'
}
type CardRead = (token: string, tenantId: string, cardId: string, signal: AbortSignal) => Promise<unknown>
const defaultCardRead: CardRead = (token, tenantId, cardId, signal) => productionApi.cardSnapshot(DEFAULT_API, token, tenantId, cardId, signal)
export function RiskReadWorkspace({ session, tenantId, value, invalidateSession, renderCard, readCard = defaultCardRead }: {
  session: AdminSession; tenantId: string; value: unknown
  invalidateSession: (token: string) => void; renderCard: (card: AdminCardDetail) => ReactNode; readCard?: CardRead
}) {
  const tokenMarker = useRef({ token: session.accessToken, marker: crypto.randomUUID() })
  if (tokenMarker.current.token !== session.accessToken) tokenMarker.current = { token: session.accessToken, marker: crypto.randomUUID() }
  const scope = adminCardSnapshotSessionScope(session.user.id, session.expiresAt, session.user.tenantId, tenantId, session.user.environment, runtimeConfig.environment, tokenMarker.current.marker)
  const allowed = scope !== null && session.user.environment === 'TEST' && session.user.permissions.some(p => ['*', 'admin:*', 'admin:read'].includes(p))
  const parsed = useMemo(() => { try { return { snapshot: parseRiskSnapshot(value), error: '' } } catch { return { snapshot: null, error: '风险读取失败或公开合同不匹配；未生成替代告警。' } } }, [value])
  const [filters, setFilters] = useState({ type: 'ALL', severity: 'ALL', search: '' })
  const [selection, setSelection] = useState<{ scope: string; source: unknown; index: number } | null>(null)
  const [card, setCard] = useState<{ scope: string; source: unknown; index: number; value: AdminCardDetail | null; busy: boolean; error: string } | null>(null)
  const controller = useRef<AbortController | null>(null), sequence = useRef(0), mounted = useRef(true)
  const live = useRef({ scope, value, index: selection?.index ?? -1 }); live.current = { scope, value, index: selection?.index ?? -1 }
  const stopCard = () => { controller.current?.abort(); sequence.current++; setCard(null) }
  useEffect(() => { controller.current?.abort(); sequence.current++; setSelection(null); setCard(null); setFilters({ type: 'ALL', severity: 'ALL', search: '' }) }, [scope, value])
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); sequence.current++ } }, [])
  const matches = parsed.snapshot?.alerts.map((alert, index) => ({ alert, index })).filter(({ alert }) =>
    (filters.type === 'ALL' || filters.type === alert.type) && (filters.severity === 'ALL' || filters.severity === alert.severity)
    && (!filters.search.trim() || [alert.cardId, alert.transactionId].some(x => x.toLowerCase().includes(filters.search.trim().toLowerCase())))) ?? []
  const selected = allowed && selection?.scope === scope && selection.source === value ? matches.find(x => x.index === selection.index) : undefined
  const visibleCard = selected && card?.scope === scope && card.source === value && card.index === selected.index ? card : null
  const filter = (patch: Partial<typeof filters>) => { stopCard(); setSelection(null); setFilters(current => ({ ...current, ...patch })) }
  const loadCard = async () => {
    if (!allowed || !scope || !selected || visibleCard?.busy) return
    stopCard(); const abort = new AbortController(); controller.current = abort; const ticket = ++sequence.current
    const index = selected.index, id = selected.alert.cardId, token = session.accessToken
    const current = () => mounted.current && !abort.signal.aborted && sequence.current === ticket && live.current.scope === scope && live.current.value === value && live.current.index === index
      && adminCardSnapshotSessionScope(session.user.id, session.expiresAt, session.user.tenantId, tenantId, session.user.environment, runtimeConfig.environment, tokenMarker.current.marker) === scope
    setCard({ scope, source: value, index, value: null, busy: true, error: '' })
    try {
      const wire = await readCard(token, tenantId, id, abort.signal)
      const result = parseCardWorkspaceResponse('read', wire, id, 'TEST')
      if (current() && result.kind === 'CARD') setCard({ scope, source: value, index, value: result.value, busy: false, error: '' })
    } catch (error) {
      if (!current()) return
      if (error instanceof ApiError && error.status === 401) invalidateSession(token)
      setCard({ scope, source: value, index, value: null, busy: false, error: riskCardReadError(error) })
    }
  }
  if (!allowed) return <p role="alert">当前会话、租户或环境不允许此 TEST 只读关联。</p>
  if (!parsed.snapshot) return <p role="alert">{parsed.error}</p>
  return <section data-risk-read-workspace><article className="panel"><h3>风险读取窗口</h3><p>摘要仅最近最多 1000 条交易；各类型先取 25 条，合并后最多返回 30 条告警。页面筛选只作用于本次返回，不是服务端全量筛选或分页。</p><dl className="card-contract-grid">{Object.entries(parsed.snapshot.summary).map(([label, number]) => <div key={label}><dt>{label}</dt><dd>{String(number)}</dd></div>)}</dl><p>生成时间：{parsed.snapshot.generatedAt}</p></article>
    <article className="panel"><h3>本次公开告警</h3><div className="card-transaction-filters"><label>告警类型<select value={filters.type} onChange={e => filter({ type: e.target.value })}><option value="ALL">全部</option><option>DECLINED_TRANSACTION</option><option>HIGH_VALUE_TRANSACTION</option></select></label><label>严重度<select value={filters.severity} onChange={e => filter({ severity: e.target.value })}><option value="ALL">全部</option><option>MEDIUM</option><option>HIGH</option></select></label><label>本次卡 ID / Provider 编号筛选<input value={filters.search} maxLength={256} onChange={e => filter({ search: e.target.value })} /></label></div><p>{matches.length} MATCHED / {parsed.snapshot.alerts.length} RETURNED</p>
      {matches.length ? <div className="table-wrap"><table><thead><tr><th>列表序号</th><th>类型</th><th>严重度</th><th>Card ID</th><th>金额 minor / 币种</th><th>查看</th></tr></thead><tbody>{matches.map(({ alert, index }) => <tr key={index}><td>{index + 1}（非业务 ID）</td><td>{alert.type}</td><td>{alert.severity}</td><td>{alert.cardId}</td><td>{alert.amountMinor} / {alert.currency}</td><td><button type="button" onClick={() => { stopCard(); setSelection({ scope, source: value, index }) }}>查看告警快照</button></td></tr>)}</tbody></table></div> : <p>本次返回范围没有匹配告警；未生成替代数据。</p>}
    </article>
    {selected && <article className="panel" data-risk-alert-snapshot><h3>告警公开快照</h3><p>本次响应列表序号 {selected.index + 1}，没有独立告警业务 ID。transactionId 为 Provider 编号，不能用于本地交易详情。</p><dl className="card-contract-grid">{Object.entries(selected.alert).map(([label, item]) => <div key={label}><dt>{label === 'transactionId' ? 'Provider 交易编号' : label}</dt><dd>{item}</dd></div>)}</dl><div className="workspace-tabs"><button type="button" disabled={visibleCard?.busy} onClick={() => void loadCard()}>读取关联卡快照</button><button type="button" onClick={() => { stopCard(); setSelection(null) }}>关闭告警快照</button></div></article>}
    {visibleCard && <article className="panel" data-risk-related-card><h3>同租户关联卡快照</h3><p>只按本告警的 cardId 读取既有精确快照合同；不是 Provider 查询。</p>{visibleCard.busy && <p role="status">正在读取关联卡…</p>}{visibleCard.error && <p role="alert">{visibleCard.error}</p>}{visibleCard.value && renderCard(visibleCard.value)}<button type="button" onClick={stopCard}>关闭关联卡</button></article>}
    <fieldset disabled><legend>风控处置、卡状态及资金写入保持冻结</legend><button>处置告警</button><button>冻结卡片</button></fieldset>
  </section>
}
