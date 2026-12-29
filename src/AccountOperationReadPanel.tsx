import { useEffect, useRef, useState } from 'react'
import { ApiError, DEFAULT_API, productionApi, type AdminSession } from './productionApi'
import { parseWalletOperationDetail, WalletOperationContractError, type WalletOperationDetail } from './walletOperationParser'
import { walletOperationSessionReadAllowed } from './walletOperationListContract'
import { acceptsMountedResponse, beginRequest, replaceRequestAbort } from './requestGeneration'
import { useScopedRequestLifecycle } from './useScopedRequestLifecycle'

type View = { scope: string; value: WalletOperationDetail | null; error: string; busy: boolean }

function readError(error: unknown): string {
  if (error instanceof WalletOperationContractError) return 'Operation 响应合同或账户关联不符；未展示替代数据。'
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Operation 会话失效，请正常登录后重试。'
    if (error.status === 403 || error.status === 404) return '无法读取该账户关联的 Operation；对象不可访问或不存在。'
    const trace = typeof error.traceId === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(error.traceId) ? ` · Trace ${error.traceId}` : ''
    if (error.status === 0 || error.status === 408) return `Operation 网络连接或请求超时 · HTTP ${error.status}${trace}`
    if (error.status >= 500 && error.status <= 599) return `Operation 服务暂不可用 · HTTP ${error.status}${trace}`
    return 'Operation 请求未完成；未展示替代数据。'
  }
  return 'Operation 响应无法核验；未展示替代数据。'
}

export function AccountOperationReadPanel({ session, tenantId, accountId, operationId, scope, now, invalidateSession, onBack }: {
  session: AdminSession
  tenantId: string
  accountId: string
  operationId: string
  scope: string
  now: () => number
  invalidateSession: (token: string) => void
  onBack: () => void
}) {
  const environment = session.user.environment
  const lifecycle = useScopedRequestLifecycle(scope)
  const currentScope = useRef(scope)
  currentScope.current = scope
  const [view, setView] = useState<View>({ scope, value: null, error: '', busy: true })
  const allowed = walletOperationSessionReadAllowed(session, tenantId, environment, now())
  const visible = allowed && view.scope === scope ? view : { value: null, error: '', busy: false }

  useEffect(() => {
    if (!walletOperationSessionReadAllowed(session, tenantId, environment, now())) return
    const ticket = beginRequest(lifecycle.requestGate.current, scope)
    const controller = replaceRequestAbort(lifecycle.requestAbort)
    const isCurrent = () => currentScope.current === scope
      && lifecycle.requestAbort.current === controller
      && walletOperationSessionReadAllowed(session, tenantId, environment, now())
      && acceptsMountedResponse(lifecycle.mounted.current, lifecycle.requestGate.current, ticket, scope)
    setView({ scope, value: null, error: '', busy: true })
    void (async () => {
      try {
        const raw = await productionApi.walletOperation(DEFAULT_API, session.accessToken, tenantId, operationId, environment, controller.signal)
        const value = parseWalletOperationDetail(raw, { operationId, tenantId, environment })
        if (value.operation.sourceAccountId !== accountId && value.operation.destinationAccountId !== accountId) {
          throw new WalletOperationContractError('Account relationship mismatch')
        }
        if (isCurrent()) setView({ scope, value, error: '', busy: false })
      } catch (error) {
        if (!isCurrent()) return
        if (error instanceof ApiError && error.status === 401) invalidateSession(session.accessToken)
        // Classify failures without echoing raw messages or distinguishing foreign/missing objects.
        setView({ scope, value: null, busy: false, error: readError(error) })
      }
    })()
  }, [accountId, environment, invalidateSession, lifecycle.mounted, lifecycle.requestAbort, lifecycle.requestGate, now, operationId, scope, session, tenantId])

  return <section data-account-operation-detail>
    <button onClick={onBack}>返回账户历史并重新读取</button>
    <h3>Wallet Operation 只读详情</h3>
    {!allowed && <p role="alert">当前会话不可读取 Operation。</p>}
    {visible.busy && <p role="status">正在读取并核验关联 Operation…</p>}
    {visible.error && <p role="alert">{visible.error}</p>}
    {visible.value && <>
      <dl><dt>Operation</dt><dd>{visible.value.operation.id}</dd><dt>类型 / 状态</dt><dd>{visible.value.operation.type} / {visible.value.operation.status}</dd><dt>金额</dt><dd>{visible.value.operation.amount} {visible.value.operation.assetCode}</dd><dt>源账户</dt><dd>{visible.value.operation.sourceAccountId ?? '—'}</dd><dt>目标账户</dt><dd>{visible.value.operation.destinationAccountId ?? '—'}</dd></dl>
      <h4>Journal 摘要</h4>
      {visible.value.journals.length ? <ul>{visible.value.journals.map(journal => <li key={journal.id}>{journal.id} · {journal.status} · {journal.referenceType} · 分录 {journal.entryCount}（DEBIT {journal.debitEntries} / CREDIT {journal.creditEntries}）· {journal.assetCodes}</li>)}</ul> : <p>该 Operation 未关联 Journal；不生成替代分录或回执。</p>}
      <p>仅展示现有详情合同的安全字段及 Journal 摘要；不将普通 Operation 当成 Treasury receipt。</p>
    </>}
  </section>
}
