import { RevenueReadWorkspace } from './RevenueReadWorkspace'
import { ManagementCatalogWorkspace } from './ManagementCatalogWorkspace'
import { FullAdminReadWorkspace } from './FullAdminReadWorkspace'
import { SupportReadWorkspace } from './SupportReadWorkspace'
import { WalletAccountHistoryWorkspace } from './WalletAccountHistoryWorkspace'
import { DigitalAssetFundsWorkspace } from './DigitalAssetFundsWorkspace'
import { LedgerWorkspace } from './LedgerWorkspace'
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Bell,
  Boxes,
  Building2,
  ChevronRight,
  CircleDollarSign,
  Code2,
  CreditCard,
  Database,
  FileCog,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Menu,
  Palette,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Unplug,
  Users,
  WalletCards,
  Webhook,
  X,
  type LucideIcon,
} from 'lucide-react'
import { runtimeConfig } from './runtimeConfig'
import { BuildIdentityLabel } from './BuildIdentityLabel'
import './card-workspace.css'
import { AdminKycPanel } from './AdminKycPanel'
import { CardConfigurationPanel, TenantCreatePanel } from './AdminWritePanels'
import {
  ApiError,
  DEFAULT_API,
  productionApi,
  type AdminSession,
  type DataSource,
  type Tenant,
} from './productionApi'
import {
  failedWalletOperationDetail,
  idleWalletOperationDetail,
  loadedWalletOperationDetail,
  loadingWalletOperationDetail,
  missingWalletOperationDetail,
  type WalletOperationDetailState,
} from './walletOperationDetail'
import {
  acceptsMountedResponse,
  acceptsResponse,
  abortCurrentRequest,
  beginRequest,
  createRequestGate,
  invalidateRequests,
  replaceRequestAbort,
  syncRequestScope,
} from './requestGeneration'
import { useScopedRequestLifecycle } from './useScopedRequestLifecycle'
import { WalletOperationsWorkspace } from './WalletOperationsWorkspace'
import { WalletTransactionsWorkspace } from './WalletTransactionsWorkspace'
import { TenantDirectory } from './TenantDirectory'
import { RiskReadWorkspace } from './RiskReadWorkspace'
import {
  ADMIN_CARD_TRANSACTION_STATUS_BY_TYPE,
  type AdminCardTransactionQuery,
} from './adminRoutes'
import {
  adminCardSnapshotFailurePolicy,
  adminCardSnapshotSessionScope,
  cardWorkspaceRequestScope,
  CardWorkspaceContractError,
  parseCardWorkspaceResponse,
  visibleCardWorkspaceState,
  type AdminCardBalance,
  type AdminCardDetail,
  type AdminCardLimits,
  type CardWorkspaceAction,
  type CardWorkspaceView,
} from './cardWorkspaceContract'
import {
  ADMIN_CARD_TRANSACTION_STATUSES,
  ADMIN_CARD_TRANSACTION_TYPES,
  appendAdminCardTransactionPage,
  cardTransactionCollectionScope,
  cardTransactionDetailScope,
  cardTransactionRequestScope,
  CardTransactionContractError,
  createCardTransactionFeed,
  parseAdminCardTransactionDetail,
  parseAdminCardTransactionPage,
  type AdminCardTransaction,
  type AdminCardTransactionFeed,
} from './cardTransactionContract'
import {
  CardTimelineContractError,
  appendAdminCardTimelinePage,
  cardTimelineCollectionScope,
  cardTimelineRequestScope,
  cardTimelineSessionReadAllowed,
  cardTimelineSessionScope,
  cardTimelineShouldClearSnapshot,
  cardTimelineShouldInvalidateSession,
  createAdminCardTimelineFeed,
  parseAdminCardTimelinePage,
} from './cardTimelineContract'
import { TreasuryReconciliationWorkspace } from './TreasuryReconciliationWorkspace'

type NavId =
  | 'overview'
  | 'tenants'
  | 'whitelabel'
  | 'programs'
  | 'cardcenter'
  | 'cardhistory'
  | 'subsystems'
  | 'funds'
  | 'dashboards'
  | 'merchanttesting'
  | 'revenue'
  | 'sandbox'
  | 'api'
  | 'operations'
  | 'risk'
  | 'permissions'
  | 'system'

type NavItem = { id: NavId; label: string; icon: LucideIcon }
type JsonRecord = Record<string, unknown>
type DataSection = { title: string; description: string; value: unknown }

const nav: NavItem[] = [
  { id: 'overview', label: '平台总览', icon: LayoutDashboard },
  { id: 'tenants', label: '租户与合作方', icon: Building2 },
  { id: 'whitelabel', label: '白标 / OEM / ODM', icon: Palette },
  { id: 'programs', label: '卡项目管理', icon: CreditCard },
  { id: 'cardcenter', label: 'Card Center', icon: WalletCards },
  { id: 'cardhistory', label: 'Card History', icon: FileCog },
  { id: 'subsystems', label: '子系统中心', icon: Boxes },
  { id: 'funds', label: '资金池与清算', icon: Landmark },
  { id: 'dashboards', label: '业务运营看板', icon: Activity },
  { id: 'merchanttesting', label: 'Merchant / Testing', icon: Building2 },
  { id: 'revenue', label: '费率与收入分成', icon: CircleDollarSign },
  { id: 'sandbox', label: 'Developer Sandbox', icon: Code2 },
  { id: 'api', label: 'API 与 Webhook', icon: Webhook },
  { id: 'operations', label: '终端用户运营', icon: Users },
  { id: 'risk', label: '风控与合规', icon: ShieldCheck },
  { id: 'permissions', label: 'Role Management', icon: LockKeyhole },
  { id: 'system', label: '系统设置与审计', icon: Settings },
]

const unavailable: Partial<Record<NavId, { title: string; detail: string }>> = {}

const capabilityRows: JsonRecord[] = [
  { module: '租户与组织中心', source: 'GET /admin/tenants', state: 'SOURCE_MAPPED' },
  { module: '钱包与账本', source: 'GET /wallet/* + /ledger/*', state: 'SOURCE_MAPPED' },
  { module: '卡片与发卡', source: 'GET/POST /cards/*', state: 'SOURCE_MAPPED' },
  { module: 'Treasury 与清算', source: 'GET /dashboards/* + /settlement/*', state: 'SOURCE_MAPPED' },
  { module: '风险与合规', source: 'GET /dashboards/risk', state: 'SOURCE_MAPPED' },
  { module: '商户支付', source: 'GET /merchants + /merchant/payments', state: 'SOURCE_MAPPED' },
  { module: '开放平台', source: 'GET /api-clients + /events', state: 'SOURCE_MAPPED' },
  { module: '白标交付', source: 'Tenant branding fields; OEM delivery contract not yet established', state: 'PARTIAL_SOURCE_MAPPED' },
  { module: '计费与分成', source: 'GET card-products + fee-policy; invoices/revenue sharing NOT_VERIFIED', state: 'PARTIAL_SOURCE_MAPPED' },
  { module: '角色管理', source: 'Session roles/permissions only', state: 'PARTIAL' },
]

function requestedView(): NavId {
  const value = new URLSearchParams(window.location.search).get('view') as NavId | null
  return value && nav.some((item) => item.id === value) ? value : runtimeConfig.previewReadOnly ? 'cardcenter' : 'overview'
}

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : { value }
}

function rowsFrom(value: unknown): JsonRecord[] {
  if (Array.isArray(value)) return value.map(asRecord)
  if (!value || typeof value !== 'object') return value === undefined ? [] : [{ value }]
  const record = value as JsonRecord
  for (const key of ['data', 'items', 'rows', 'positions', 'operations', 'transactions', 'events', 'clients', 'artifacts']) {
    if (Array.isArray(record[key])) return (record[key] as unknown[]).map(asRecord)
  }
  return [record]
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'YES' : 'NO'
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') return String(value)
  const serialized = JSON.stringify(value)
  return serialized.length > 90 ? `${serialized.slice(0, 87)}…` : serialized
}

function errorText(value: unknown): string {
  if (value instanceof ApiError) return value.message
  return value instanceof Error ? value.message : 'Railway API request failed'
}

function cardWorkspaceErrorText(value: unknown): string {
  if (value instanceof CardWorkspaceContractError) return value.message
  if (value instanceof CardTransactionContractError) return value.message
  if (value instanceof CardTimelineContractError) return value.message
  if (value instanceof ApiError) {
    if (value.status === 401 || value.status === 403) return 'Admin session is not authorized for this Card request'
    if (value.status === 404) return 'Card was not found in the selected tenant'
    if (value.status === 408 || value.status === 0) return 'Card service is temporarily unavailable'
    return `Card request failed · HTTP ${value.status} · Trace ${value.traceId}`
  }
  return 'Card request could not be completed'
}

async function settledSection(title: string, description: string, promise: Promise<unknown>): Promise<DataSection> {
  try {
    return { title, description, value: await promise }
  } catch (error) {
    return { title, description, value: { status: 'UNAVAILABLE', error: errorText(error) } }
  }
}

export default function AdminApp() {
  const [session, setSession] = useState<AdminSession | null>(null)
  const [tenantInput, setTenantInput] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState('')

  const login = async (event: FormEvent) => {
    event.preventDefault()
    setLoginBusy(true)
    setLoginError('')
    try {
      // Login is the authoritative readiness check. Avoid a redundant database-backed
      // health request immediately before authentication.
      const next = await productionApi.login(DEFAULT_API, tenantInput.trim(), email.trim(), password)
      if (next.user.environment !== runtimeConfig.environment) {
        await productionApi.logout(DEFAULT_API, next.accessToken)
        throw new Error(`账号环境是 ${next.user.environment}，当前构建环境是 ${runtimeConfig.environment}`)
      }
      setPassword('')
      setSession(next)
    } catch (error) {
      setPassword('')
      setSession(null)
      setLoginError(errorText(error))
    } finally {
      setLoginBusy(false)
    }
  }

  const logout = async () => {
    const token = session?.accessToken
    setSession(null)
    setPassword('')
    if (token) {
      try {
        await productionApi.logout(DEFAULT_API, token)
      } catch {
        // The browser session is still destroyed when remote revocation is unavailable.
      }
    }
  }

  const invalidateSession = useCallback((expectedAccessToken: string) => {
    setSession((current) => current?.accessToken === expectedAccessToken ? null : current)
  }, [])

  // Business-session expiry is independent of the continuous preview service.
  useEffect(() => {
    if (!session) return
    let timeout: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      const remaining = Date.parse(session.expiresAt) - Date.now()
      if (!Number.isFinite(remaining) || remaining <= 0) {
        invalidateSession(session.accessToken)
        return
      }
      timeout = setTimeout(schedule, Math.min(remaining, 2_147_483_647))
    }
    schedule()
    return () => clearTimeout(timeout)
  }, [session, invalidateSession])

  if (!session) {
    return (
      <main className="admin-login">
        <section className="login-brand">
          <div className="login-logo">F</div>
          <span>FASTLINK FINANCIAL SAAS</span>
          <h1>运营管理后台</h1>
          <p>使用后端管理员会话和租户权限。连接失败时不提供 Demo 或 Mock fallback。</p>
          <div className="login-source"><i />{runtimeConfig.environment} · {DEFAULT_API}</div>
        </section>
        <form className="login-card" onSubmit={login}>
          <div>
            <span>SECURE ADMIN ACCESS</span>
            <h2>管理员登录</h2>
            <p>凭证只用于本次登录请求，不写入浏览器存储。</p>
          </div>
          <label>Tenant ID / Slug<input required value={tenantInput} onChange={(event) => setTenantInput(event.target.value)} autoComplete="organization" /></label>
          <label>管理员邮箱<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" /></label>
          <label>密码<div className="password-field"><KeyRound /><input required minLength={10} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" /></div></label>
          {loginError && <div className="inline-error"><AlertTriangle />{loginError}</div>}
          <button disabled={loginBusy}>{loginBusy ? <><LoaderCircle className="spin" />正在连接后端…</> : '登录后台'}</button>
        </form>
      </main>
    )
  }

  return <AuthenticatedAdmin key={session.accessToken} session={session} onLogout={() => void logout()} invalidateSession={invalidateSession} />
}

function AuthenticatedAdmin({ session, onLogout, invalidateSession }: { session: AdminSession; onLogout: () => void; invalidateSession: (expectedAccessToken: string) => void }) {
  const [active, setActive] = useState<NavId>(requestedView)
  const [traceLink, setTraceLink] = useState('')
  const [traceReturn, setTraceReturn] = useState<NavId|null>(null)
  const [visitedReadPages,setVisitedReadPages]=useState<NavId[]>([active])
  useEffect(()=>{setVisitedReadPages(p=>p.includes(active)?p:[...p,active])},[active])
  const [mobile, setMobile] = useState(false)
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [tenantId, setTenantId] = useState(session.user.tenantId)
  const [sections, setSections] = useState<DataSection[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tenantError, setTenantError] = useState('')
  const [query, setQuery] = useState('')
  const source = session.user.environment as DataSource
  const token = session.accessToken
  const selectedTenant = tenants.find((item) => item.id === tenantId)
  const current = nav.find((item) => item.id === active) ?? nav[0]


  useEffect(() => {
    let cancelled = false
    const loadTenants = async () => {
      setTenantError('')
      try {
        const result = runtimeConfig.previewReadOnly
          ? [await productionApi.tenant(DEFAULT_API, token, session.user.tenantId, 'TEST')]
          : await productionApi.tenants(DEFAULT_API, token)
        if (!cancelled) setTenants(result)
      } catch (initialError) {
        if (runtimeConfig.previewReadOnly) { if (!cancelled) setTenantError(errorText(initialError)); return }
        try {
          if (session.user.environment === 'UAT') throw new Error('Tenant detail is unavailable outside the Backend environment contract')
          const currentTenant = await productionApi.tenant(DEFAULT_API, token, session.user.tenantId, session.user.environment)
          if (!cancelled) setTenants([currentTenant])
        } catch (error) {
          if (!cancelled) setTenantError(errorText(error))
        }
      }
    }
    void loadTenants()
    return () => { cancelled = true }
  }, [session.user.tenantId, token])

  const load = useCallback(async () => {
    if (!tenantId || unavailable[active] || ['programs', 'cardcenter', 'cardhistory', 'operations', 'permissions', 'subsystems', 'funds', 'merchanttesting', 'api', 'sandbox', 'revenue', 'whitelabel'].includes(active)) {
      setSections([])
      setError('')
      return
    }
    setBusy(true)
    setError('')
    setSections([])
    try {
      let next: DataSection[] = []
      if (active === 'overview') {
        next = await Promise.all([
          settledSection('Backend Readiness', 'Railway live readiness and release SHA', productionApi.systemReadiness(DEFAULT_API)),
          settledSection('Integration Readiness', '服务级配置存在性与冻结状态；不代表当前租户接线或 Provider 实测', productionApi.readiness(DEFAULT_API, token, tenantId)),
          settledSection('Treasury Positions', 'Live financial positions', productionApi.treasury(DEFAULT_API, token, tenantId, source)),
          settledSection('Data Contamination', 'Legacy Demo / Mock contamination audit', productionApi.contamination(DEFAULT_API, token, tenantId, source)),
        ])
      } else if (active === 'tenants') {
        next = []
      } else if (active === 'dashboards') {
        next = await Promise.all([
          settledSection('Treasury Dashboard', 'Railway live business table', productionApi.treasury(DEFAULT_API, token, tenantId, source)),
          settledSection('Settlement Dashboard', 'Railway live business table', productionApi.settlementDashboard(DEFAULT_API, token, tenantId, source)),
          settledSection('Risk Dashboard', 'Declines, high-value alerts and frozen-card exposure', productionApi.riskDashboard(DEFAULT_API, token, tenantId, source)),
        ])
      } else if (active === 'merchanttesting') {
        next = await Promise.all([
          settledSection('Merchants', 'Real merchant profiles', productionApi.merchants(DEFAULT_API, token, tenantId, source)),
          settledSection('Merchant Payments', 'Real payment, clearing and settlement history', productionApi.merchantPayments(DEFAULT_API, token, tenantId, source)),
        ])
      } else if (active === 'sandbox') {
        if (!['SANDBOX', 'TEST'].includes(source)) {
          next = [{ title: 'BLOCKED · Environment Mismatch', description: '非生产模拟环境不会回退到其他数据源。', value: { currentEnvironment: source, requiredEnvironment: 'SANDBOX_OR_TEST' } }]
        } else {
          next = await Promise.all([
            settledSection('Mock Contamination Audit', 'Sandbox source integrity', productionApi.contamination(DEFAULT_API, token, tenantId, source)),
            settledSection('Evidence Repository', 'Real stored acceptance evidence', productionApi.evidence(DEFAULT_API, token, tenantId, source)),
          ])
        }
      } else if (active === 'api') {
        next = await Promise.all([
          settledSection('API Clients', 'Tenant API clients; secret values are never returned after creation', productionApi.apiClients(DEFAULT_API, token, tenantId)),
          settledSection('Domain Events', 'Persisted event stream used for webhook operations', productionApi.events(DEFAULT_API, token, tenantId, source)),
        ])
      } else if (active === 'risk') {
        next = [await settledSection('风险与合规', 'Live risk dashboard from Railway', productionApi.riskDashboard(DEFAULT_API, token, tenantId, source))]
      } else if (active === 'system') {
        next = await Promise.all([
          settledSection('Runtime Readiness', 'Database, schema and provider configuration', productionApi.systemReadiness(DEFAULT_API)),
          settledSection('Authenticated Identity', 'Current server-side Session, roles and permissions', productionApi.me(DEFAULT_API, token)),
          settledSection('Evidence Summary', 'Immutable evidence completeness', productionApi.evidenceSummary(DEFAULT_API, token, tenantId, source)),
          settledSection('Daily Closing', 'Financial operational close and blockers', productionApi.dailyClosing(DEFAULT_API, token, tenantId, source)),
        ])
      }
      setSections(next)
    } catch (error) {
      setError(errorText(error))
    } finally {
      setBusy(false)
    }
  }, [active, source, tenantId, tenants, token])

  useEffect(() => { void load() }, [load])

  const switchPage = (id: NavId) => {
    setTraceReturn(null)
    setActive(id)
    setMobile(false)
    setQuery('')
    const url = new URL(window.location.href)
    url.searchParams.set('view', id)
    window.history.replaceState({}, '', url)
  }

  const openLinkedTrace=(traceId:string)=>{const origin=active;setTraceLink(traceId);switchPage('operations');setTraceReturn(origin)}

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? 'open' : ''}`}>
        <div className="brand"><div className="brand-mark">F</div><div><b>FastLink</b><span>FINANCIAL SAAS CONTROL</span></div><button className="mobile-close" onClick={() => setMobile(false)}><X /></button></div>
        <div className="live-badge"><i />{source} · {runtimeConfig.previewReadOnly ? 'READ-ONLY PREVIEW' : 'RAILWAY LIVE'}</div>
        <nav>{nav.map(({ id, label, icon: Icon }) => <button key={id} className={active === id ? 'active' : ''} onClick={() => switchPage(id)}><Icon size={18} /><span>{label}</span>{unavailable[id] && <em>!</em>}</button>)}</nav>
        <div className="sidebar-foot"><div className="identity"><b>{session.user.email}</b><span>{session.user.roles.join(', ')}</span></div><button onClick={onLogout}><LogOut size={17} />退出登录</button></div>
      </aside>
      {mobile && <div className="scrim" onClick={() => setMobile(false)} />}
      <main className="admin-main">
        <header className="topbar">
          <div className="title-wrap"><button className="menu-btn" onClick={() => setMobile(true)}><Menu /></button><div><h1>{current.label}</h1><p>FastLink Financial SaaS Platform · {source} · Railway API</p></div></div>
          <div className="top-actions">
            <span className="role-badge">{session.user.roles[0] ?? 'ADMIN'}</span>
            <select className="tenant-select" disabled={runtimeConfig.previewReadOnly} value={tenantId} onChange={(event) => setTenantId(event.target.value)}>{runtimeConfig.previewReadOnly && <option value={session.user.tenantId}>{session.user.tenantId}</option>}{tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.brandName || tenant.legalName}</option>)}</select>
            <label className="search-box"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="筛选当前真实数据…" /></label>
            <button className="icon-btn" disabled={busy} onClick={() => void load()} title={busy ? 'Railway 数据加载中' : '刷新 Railway 数据'}><RefreshCw className={busy ? 'spin' : ''} size={18} /></button>
            <button className="icon-btn" title="通知中心尚无正式读取合同"><Bell size={18} /></button>
          </div>
        </header>
        <div className="runtime-strip">
          <span><i />Data Source: <b>{source}</b></span>
          <span>Tenant: <b>{selectedTenant?.brandName || tenantId}</b></span>
          <span>API: <b>{DEFAULT_API}</b></span>
          <BuildIdentityLabel />
        </div>
        <div className="page-content">
          {tenantError && <div role="alert" className="inline-error page-error" data-tenant-read-error><Unplug />{tenantError}</div>}
          {error && <div className="inline-error page-error"><Unplug />{error}</div>}
          {runtimeConfig.previewReadOnly && <p>完整 Admin 页面已保留；仅显示当前租户已接线的只读结果，菜单可见不代表接口已验收或已获权限。</p>}
          {runtimeConfig.previewReadOnly && source==='TEST' && tenantId==='b9_tenant_A_20261016' && <p role="note" data-synthetic-fixture-disclosure>TEST 合成数据预览：本租户的卡、交易及标识 SYNTHETIC / b17_admin_ui_20261026 的目录记录用于界面验收；人工零值快照和合成拒绝记录不代表 Provider 实况、自然交易或真实资金。</p>}
          <>
          {unavailable[active] ? <Unavailable {...unavailable[active]!} /> : null}
          {active === 'subsystems' && (runtimeConfig.previewReadOnly ? <ManagementCatalogWorkspace session={session} tenantId={tenantId} mode="capabilities" onUnauthorized={onLogout} onNavigate={page => { const item=nav.find(n=>n.id===page); if(item)switchPage(item.id) }} /> : <DataCard section={{ title: 'FastLink 子系统能力地图', description: '静态源码 API 映射；不代表当前预览可达性或运行验收。', value: capabilityRows }} query={query} />)}
          {active === 'tenants' && <TenantWorkspace session={session} tenants={tenants} selectedTenantId={tenantId} invalidateSession={invalidateSession} onCreated={(tenant) => { setTenants((current) => [tenant, ...current.filter((item) => item.id !== tenant.id)]); setTenantId(tenant.id) }} />}
          {active === 'permissions' && <><Permissions session={session} />{runtimeConfig.previewReadOnly&&<ManagementCatalogWorkspace session={session} tenantId={tenantId} mode="roles" onUnauthorized={onLogout}/>}</>}
          {(['merchanttesting','api','sandbox'] as const).filter(page=>page===active||visitedReadPages.includes(page)).map(page=><div key={page} hidden={active!==page} data-read-workspace={page}><FullAdminReadWorkspace session={session} tenantId={tenantId} page={page} isActive={active===page} onUnauthorized={onLogout} onSelectTrace={openLinkedTrace}/></div>)}
          {active === 'whitelabel' && runtimeConfig.previewReadOnly && <><ManagementCatalogWorkspace session={session} tenantId={tenantId} mode="branding" onUnauthorized={onLogout} /><fieldset disabled><legend>品牌扩展配置 · Backend Contract Missing · 未开放写入</legend><label>品牌素材<input placeholder="当前读取合同尚未提供" /></label><label>域名<input placeholder="当前读取合同尚未提供" /></label><button type="button">保存品牌</button><button type="button">创建交付任务</button></fieldset></>}
          {active === 'whitelabel' && !runtimeConfig.previewReadOnly && <section className="panel"><h2>品牌与白标</h2><p>以下基础品牌字段来自当前租户读取合同；OEM / ODM 项目、品牌素材、域名绑定及交付任务仍待实际合同与原件核实。</p>{selectedTenant ? <dl className="treasury-summary-grid"><div><dt>租户 ID</dt><dd>{selectedTenant.id}</dd></div><div><dt>品牌名称</dt><dd>{selectedTenant.brandName}</dd></div><div><dt>法定名称</dt><dd>{selectedTenant.legalName}</dd></div><div><dt>Slug</dt><dd>{selectedTenant.slug}</dd></div><div><dt>环境</dt><dd>{selectedTenant.environment}</dd></div></dl> : <p>尚未取得当前租户结果；不使用演示品牌。</p>}<fieldset disabled><legend>品牌与交付配置 · 未开放写入</legend><label>品牌素材<input placeholder="当前读取合同尚未提供" /></label><label>域名<input placeholder="当前读取合同尚未提供" /></label><button type="button">保存品牌</button><button type="button">创建交付任务</button></fieldset></section>}
          {runtimeConfig.previewReadOnly&&(active==='system'||visitedReadPages.includes('system'))&&<div hidden={active!=='system'} data-read-workspace="system"><ManagementCatalogWorkspace session={session} tenantId={tenantId} mode="audit" isActive={active==='system'} onUnauthorized={onLogout} onSelectTrace={openLinkedTrace}/></div>}
          {active==='operations'&&traceReturn&&<button type="button" onClick={()=>switchPage(traceReturn)}>返回{nav.find(x=>x.id===traceReturn)?.label}原记录</button>}
          {active === 'revenue' && <section><section className="panel"><h2>费率、计费与分成</h2><p>读取既有产品模板与租户费率策略。实际收入与分成应来自 FeeAssessment 和 CustomerReferral 持久化记录；新增只读候选仅接通这两项记录，不开放财务写入。策略默认值不代表已实现收入，不创建记账记录来填充页面。</p></section>{runtimeConfig.previewReadOnly && <RevenueReadWorkspace session={session} tenantId={tenantId} onUnauthorized={onLogout} />}<CardConfigurationPanel session={session} tenantId={tenantId} onCardCreated={() => undefined} /></section>}
          {active === 'programs' && runtimeConfig.previewReadOnly && <ManagementCatalogWorkspace session={session} tenantId={tenantId} mode="products" onUnauthorized={onLogout} />}
          {active === 'programs' && <CardConfigurationPanel session={session} tenantId={tenantId} onCardCreated={() => undefined} />}
          {!runtimeConfig.previewReadOnly && active === 'cardcenter' && <CardConfigurationPanel session={session} tenantId={tenantId} onCardCreated={() => undefined} />}
          {active === 'cardcenter' && <CardWorkspace session={session} tenantId={tenantId} mode="card" invalidateSession={invalidateSession} />}
          {active === 'cardhistory' && <CardWorkspace session={session} tenantId={tenantId} mode="history" invalidateSession={invalidateSession} />}
          {active === 'operations' && <OperationsWorkspace session={session} tenantId={tenantId} onUnauthorized={onLogout} invalidateSession={invalidateSession} initialTraceId={traceLink} />}
          {active === 'funds' && <OperationsWorkspace session={session} tenantId={tenantId} onUnauthorized={onLogout} invalidateSession={invalidateSession} surface="funds" />}
          {!unavailable[active] && !['tenants', 'subsystems', 'permissions', 'programs', 'cardcenter', 'cardhistory', 'operations', 'funds', 'merchanttesting', 'api', 'sandbox', 'revenue', 'whitelabel'].includes(active) && (
            <>
              <PageHeading title={current.label} tenant={selectedTenant?.brandName || tenantId} source={source} busy={busy} refresh={() => void load()} />
              {busy && !sections.length ? <Loading /> : sections.map((section) => (active === 'risk' || active === 'dashboards') && (section.title === '风险与合规' || section.title === 'Risk Dashboard') && !(section.value && typeof section.value === 'object' && 'status' in section.value && section.value.status === 'UNAVAILABLE') ? <RiskReadWorkspace key={`${tenantId}:${section.title}`} session={session} tenantId={tenantId} value={section.value} invalidateSession={invalidateSession} renderCard={(card) => <CardFields card={card} />} /> : <DataCard key={section.title} section={section} query={query} />)}
              {!busy && !sections.length && <Empty />}
            </>
          )}
          </>
        </div>
      </main>
    </div>
  )
}

function TenantWorkspace({ session, tenants, selectedTenantId, invalidateSession, onCreated }: {
  session: AdminSession
  tenants: Tenant[]
  selectedTenantId: string
  invalidateSession: (expectedAccessToken: string) => void
  onCreated: (tenant: Tenant) => void
}) {
  const [detail, setDetail] = useState<Tenant | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  const environment = session.user.environment === 'UAT' ? null : session.user.environment
  const mountedScope = `${session.accessToken}\0${environment ?? 'UNSUPPORTED'}\0${selectedTenantId}`
  const mountedScopeRef = useRef(mountedScope)
  mountedScopeRef.current = mountedScope
  const open = async (tenantId: string) => {
    if (!environment) {
      setError('Tenant detail is unavailable outside SANDBOX, TEST or PRODUCTION')
      return
    }
    controller.current?.abort()
    const request = new AbortController()
    controller.current = request
    const requestScope = mountedScopeRef.current
    const requestToken = session.accessToken
    setBusy(true)
    setError('')
    setDetail(null)
    try {
      const value = await productionApi.tenant(DEFAULT_API, session.accessToken, tenantId, environment, request.signal)
      if (!request.signal.aborted && mountedScopeRef.current === requestScope) {
        setDetail(value)
      }
    } catch (error) {
      if (!request.signal.aborted && mountedScopeRef.current === requestScope) {
        if (error instanceof ApiError && error.status === 401) invalidateSession(requestToken)
        setError(errorText(error))
      }
    } finally {
      if (!request.signal.aborted && mountedScopeRef.current === requestScope) setBusy(false)
    }
  }
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    controller.current?.abort()
    setDetail(null)
    setError('')
    setBusy(false)
  }, [mountedScope])
  return <>
    <PageHeading title="租户与合作方" tenant={selectedTenantId} source={environment ?? session.user.environment} busy={busy} refresh={() => void open(selectedTenantId)} disabled={!selectedTenantId || !environment} description="点击租户条目读取当前管理员环境中的精确详情合同；切换请求时不保留旧详情。" />
    {<TenantCreatePanel session={session} onCreated={onCreated} />}
    <TenantDirectory key={mountedScope} tenants={tenants} busy={busy} unverified={runtimeConfig.previewReadOnly && !tenants.length} onOpen={(tenantId) => void open(tenantId)} />
    {busy && <Loading />}
    {error && <div className="inline-error page-error"><AlertTriangle />{error}</div>}
    {detail && <article className="panel card-contract-panel"><div className="panel-title"><div><h3>Tenant Detail</h3><p>GET /admin/tenants/{detail.id} · VERIFIED PUBLIC CONTRACT</p></div><span className="record-count">READ ONLY</span></div><dl className="card-contract-grid">{[
      ['Tenant ID', detail.id], ['Legal name', detail.legalName], ['Brand name', detail.brandName], ['Slug', detail.slug],
      ['Status', detail.status], ['Environment', detail.environment], ['Created at', detail.createdAt], ['Updated at', detail.updatedAt],
    ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><button type="button" onClick={() => setDetail(null)}>关闭租户详情</button></article>}
  </>
}

function PageHeading({ title, tenant, source, busy, refresh, disabled = false, description }: { title: string; tenant: string; source: string; busy: boolean; refresh: () => void; disabled?: boolean; description?: string }) {
  return <div className="page-head"><div><span>DATA SOURCE · {source}</span><h2>{title}</h2><p>{description ?? `${tenant} · 页面清空旧响应后再读取 Railway，失败时不显示缓存数据。`}</p></div><button className="primary-btn" disabled={busy || disabled} onClick={refresh}><RefreshCw className={busy ? 'spin' : ''} />刷新真实数据</button></div>
}

function Loading() {
  return <section className="empty-state"><LoaderCircle className="spin" /><h3>正在读取 Railway API</h3><p>不会加载本地替代数据。</p></section>
}

function Empty() {
  return <section className="empty-state"><Database /><h3>NO DATA</h3><p>当前正式 API 未返回可显示记录。</p></section>
}

function Unavailable({ title, detail }: { title: string; detail: string }) {
  return <><PageHeading title={title} tenant="External Dependency" source={runtimeConfig.environment} busy={false} refresh={() => undefined} /><section className="unavailable"><AlertTriangle /><div><h3>页面入口与设计已恢复</h3><p>{detail}</p><b>旧 Demo / Mock 数据未恢复。</b></div></section></>
}

function DataCard({ section, query }: { section: DataSection; query: string }) {
  const rows = rowsFrom(section.value)
  const filtered = query.trim() ? rows.filter((row) => JSON.stringify(row).toLowerCase().includes(query.toLowerCase())) : rows
  return <article className="panel data-panel"><div className="panel-title"><div><h3>{section.title}</h3><p>{section.description}</p></div><span className="record-count">{filtered.length} RECORDS</span></div><GenericTable rows={filtered} /></article>
}

function GenericTable({ rows }: { rows: JsonRecord[] }) {
  const columns = useMemo(() => {
    const keys: string[] = []
    rows.slice(0, 20).forEach((row) => Object.keys(row).forEach((key) => { if (!keys.includes(key) && keys.length < 8) keys.push(key) }))
    return keys
  }, [rows])
  if (!rows.length) return <div className="table-empty">API 返回空集合；未生成替代记录。</div>
  return <div className="table-wrap"><table><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{rows.slice(0, 200).map((row, index) => <tr key={String(row.id ?? row.traceId ?? index)}>{columns.map((column) => <td key={column} title={displayValue(row[column])}>{displayValue(row[column])}</td>)}</tr>)}</tbody></table></div>
}

function CardFields({ card }: { card: AdminCardDetail }) {
  const fields = [
    ['Card ID', card.id], ['Customer ID', card.customerId], ['Environment', card.environment],
    ['Type', card.type], ['Status', card.status], ['Masked PAN', card.maskedPan], ['Last 4', card.last4],
    ['Expiry month', card.expiryMonth], ['Expiry year', card.expiryYear], ['Currency', card.currency], ['Alias', card.alias],
    ['Created at', card.createdAt], ['Updated at', card.updatedAt],
  ] as const
  return <dl className="card-contract-grid">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayValue(value)}</dd></div>)}</dl>
}

function BalanceFields({ balance }: { balance: AdminCardBalance }) {
  const fields = [
    ['Card ID', balance.cardId],
    ['Available (minor)', balance.availableBalanceMinor], ['Current (minor)', balance.currentBalanceMinor],
    ['Pending (minor)', balance.pendingAmountMinor], ['Currency', balance.currency], ['As of', balance.asOf],
  ] as const
  return <dl className="card-contract-grid balance-grid">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

function LimitsFields({ limits }: { limits: AdminCardLimits }) {
  const fields = [
    ['Card ID', limits.cardId], ['Single transaction (minor)', limits.singleTransactionMinor],
    ['Daily spend (minor)', limits.dailySpendMinor], ['Monthly spend (minor)', limits.monthlySpendMinor],
    ['Daily ATM (minor)', limits.dailyAtmMinor], ['As of', limits.asOf],
  ] as const
  return <dl className="card-contract-grid balance-grid">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayValue(value)}</dd></div>)}</dl>
}

function CardReadOnlyPanel({ view, description }: { view: Extract<CardWorkspaceView, { kind: 'CARD' | 'BALANCE' | 'LIMITS' }>; description: string }) {
  const title = view.kind === 'CARD' ? 'Card Detail Snapshot' : view.kind === 'BALANCE' ? 'Card Balance Snapshot' : 'Card Limits Snapshot'
  return <article className="panel card-contract-panel"><div className="panel-title"><div><h3>{title}</h3><p>{description}</p></div><span className="record-count">PERSISTED · NO PROVIDER</span></div>{view.kind === 'CARD' ? <CardFields card={view.value} /> : view.kind === 'BALANCE' ? <BalanceFields balance={view.value} /> : <LimitsFields limits={view.value} />}</article>
}

function TransactionFields({ transaction }: { transaction: AdminCardTransaction }) {
  return <dl className="card-contract-grid">{Object.entries(transaction).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayValue(value)}</dd></div>)}</dl>
}

function CardTransactionsPanel({ feed, selected, busy, next, select }: {
  feed: AdminCardTransactionFeed
  selected: AdminCardTransaction | null
  busy: boolean
  next: () => void
  select: (transactionId: string) => void
}) {
  const rows = feed.transactions.map((transaction) => ({
    id: transaction.id,
    status: transaction.status,
    type: transaction.type,
    amountMinor: transaction.amountMinor,
    authorizedAmountMinor: transaction.authorizedAmountMinor,
    clearedAmountMinor: transaction.clearedAmountMinor,
    settledAmountMinor: transaction.settledAmountMinor,
    reversedAmountMinor: transaction.reversedAmountMinor,
    refundedAmountMinor: transaction.refundedAmountMinor,
    currency: transaction.currency,
    merchantName: transaction.merchantName,
    merchantCategory: transaction.merchantCategory,
    occurredAt: transaction.occurredAt,
  }))
  return <section className="card-transaction-results"><DataCard section={{ title: 'Card Transactions', description: 'Data Source: Railway Backend · 精确 13 个公开字段，只读 GET', value: rows }} query="" /><label className="card-transaction-detail-select">交易详情<select value={selected?.id ?? ''} disabled={busy} onChange={(event) => { if (event.target.value) select(event.target.value) }}><option value="">选择交易</option>{feed.transactions.map((transaction) => <option key={transaction.id} value={transaction.id}>{transaction.id}</option>)}</select></label>{selected && <article className="panel card-contract-panel"><div className="panel-title"><div><h3>Card Transaction Detail</h3><p>独立详情 GET 已绑定当前管理员、租户、环境、Card、筛选条件和交易 ID。</p></div><span className="record-count">EXACT 13 FIELDS</span></div><TransactionFields transaction={selected} /></article>}{feed.nextCursor && <button className="card-transaction-next" disabled={busy} onClick={next}>{busy ? '读取中…' : '下一页'}</button>}</section>
}

function Permissions({ session }: { session: AdminSession }) {
  const rows = [
    ...session.user.roles.map((role) => ({ type: 'ROLE', value: role, source: 'GET /admin/auth/me' })),
    ...session.user.permissions.map((permission) => ({ type: 'PERMISSION', value: permission, source: 'GET /admin/auth/me' })),
  ]
  return <><PageHeading title="Role Management" tenant={session.user.tenantId} source={session.user.environment} busy={false} refresh={() => undefined} /><section className="unavailable partial"><ShieldCheck /><div><h3>当前会话权限与持久化角色目录分列</h3><p>本节仅展示服务端Session；下方持久化角色目录使用独立的受限读取合同。缺少专项列权或行隔离时明确报错，不回退到Session或演示数据；全局角色目录与成员写入没有开放。</p></div></section><DataCard section={{ title: 'Authenticated RBAC', description: 'No local role seed or fake permission matrix', value: rows }} query="" /></>
}

function CardWorkspace({ session, tenantId, mode, invalidateSession }: { session: AdminSession; tenantId: string; mode: 'card' | 'history'; invalidateSession: (expectedAccessToken: string) => void }) {
  const [cardId, setCardId] = useState('')
  const [view, setView] = useState<CardWorkspaceView | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [transactionQuery, setTransactionQuery] = useState<AdminCardTransactionQuery>({ status: 'ALL', limit: 25 })
  const [transactionFeed, setTransactionFeed] = useState<AdminCardTransactionFeed>(() => createCardTransactionFeed(''))
  const [selectedTransaction, setSelectedTransaction] = useState<AdminCardTransaction | null>(null)
  const [transactionsLoaded, setTransactionsLoaded] = useState(false)
  const source = session.user.environment as DataSource
  const tokenIdentity = useRef<{ session: AdminSession; token: string; marker: string } | null>(null)
  if (!tokenIdentity.current || tokenIdentity.current.session !== session) {
    tokenIdentity.current = { session, token: session.accessToken, marker: crypto.randomUUID() }
  }
  const tokenMarker = tokenIdentity.current.marker
  const timelineSessionScope = cardTimelineSessionScope(session, runtimeConfig.environment, tenantId, tokenMarker)
  const snapshotSessionScope = adminCardSnapshotSessionScope(
    session.user.id,
    session.expiresAt,
    session.user.tenantId,
    tenantId,
    source,
    runtimeConfig.environment,
    tokenMarker,
  )
  const baseScope = mode === 'history'
    ? timelineSessionScope ?? `blocked-card-timeline\u0000${tokenMarker}`
    : snapshotSessionScope ?? `blocked-card-snapshots\u0000${tokenMarker}`
  const { mounted, requestAbort: transactionAbort, requestGate } = useScopedRequestLifecycle(baseScope)
  const stateScope = useRef(baseScope)
  const liveBaseScope = useRef(baseScope)
  const currentToken = useRef(session.accessToken)
  const invalidateSessionRef = useRef(invalidateSession)
  currentToken.current = session.accessToken
  liveBaseScope.current = baseScope
  invalidateSessionRef.current = invalidateSession
  const display = visibleCardWorkspaceState(stateScope.current, baseScope, { cardId, view, busy, error })
  const scopeIsCurrent = stateScope.current === baseScope
  const collectionScope = cardTransactionCollectionScope(session.user.id, session.expiresAt, tenantId, source, display.cardId.trim(), transactionQuery)
  const visibleTransactionFeed = transactionFeed.scope === collectionScope
    ? transactionFeed
    : createCardTransactionFeed(collectionScope)
  const historySessionAllowed = timelineSessionScope !== null
  const snapshotSessionAllowed = snapshotSessionScope !== null
  const previewScopeAllowed = !runtimeConfig.previewReadOnly || (runtimeConfig.environment === 'TEST' && source === 'TEST' && session.user.tenantId === tenantId)
  const workspaceReadAllowed = previewScopeAllowed && (mode === 'history' ? historySessionAllowed : snapshotSessionAllowed)

  const run = async (action: CardWorkspaceAction, cursor: string | null = null) => {
    if (runtimeConfig.previewReadOnly && !['read', 'balance', 'limits', 'transactions', 'history'].includes(action)) {
      setError('当前预览仅开放已授权的卡片读取；写入操作未开放。')
      return
    }
    if (!scopeIsCurrent || !workspaceReadAllowed) return
    const id = cardId.trim()
    if (!id) {
      abortCurrentRequest(transactionAbort)
      invalidateRequests(requestGate.current)
      setBusy('')
      setError('请输入真实 Card ID')
      setView(null)
      setTransactionFeed(createCardTransactionFeed(collectionScope))
      setSelectedTransaction(null)
      setTransactionsLoaded(false)
      return
    }
    if (mode === 'card' && !snapshotSessionAllowed) {
      abortCurrentRequest(transactionAbort)
      invalidateRequests(requestGate.current)
      setBusy('')
      setError('Card snapshots only permit the current home-tenant SANDBOX or TEST Admin session')
      setView(null)
      return
    }
    if (action === 'history' && !cardTimelineSessionReadAllowed(session, runtimeConfig.environment, tenantId)) {
      abortCurrentRequest(transactionAbort)
      invalidateRequests(requestGate.current)
      setBusy('')
      setError('Card timeline only permits a current SANDBOX or TEST Admin session')
      return
    }
    const transactionScope = cardTransactionCollectionScope(session.user.id, session.expiresAt, tenantId, source, id, transactionQuery)
    const timelineScope = cardTimelineCollectionScope(session.user.id, session.expiresAt, tenantId, source, id, tokenMarker)
    const snapshotAction = action === 'read' || action === 'balance' || action === 'limits'
    const requestScope = action === 'transactions'
      ? cardTransactionRequestScope(session.user.id, session.expiresAt, tenantId, source, id, transactionQuery, cursor)
      : action === 'history'
        ? cardTimelineRequestScope(session.user.id, session.expiresAt, tenantId, source, id, tokenMarker)
        : `${cardWorkspaceRequestScope(session.user.id, session.expiresAt, tenantId, source, mode, id, action)}\u0000${tokenMarker}`
    const ticket = beginRequest(requestGate.current, requestScope)
    const controller = action === 'transactions' || action === 'history' || snapshotAction ? replaceRequestAbort(transactionAbort) : null
    const capturedToken = session.accessToken
    const capturedTokenMarker = tokenMarker
    const previousFeed = cursor === null ? createCardTransactionFeed(transactionScope) : visibleTransactionFeed
    const acceptsCurrentCompletion = () => acceptsMountedResponse(mounted.current, requestGate.current, ticket, requestScope)
      && liveBaseScope.current === baseScope
      && currentToken.current === capturedToken
      && tokenIdentity.current?.marker === capturedTokenMarker
      && (action !== 'history' || cardTimelineSessionReadAllowed(session, runtimeConfig.environment, tenantId))
      && (!snapshotAction || snapshotSessionScope !== null)
    setBusy(action)
    setError('')
    // Persisted snapshot and history refreshes retain their last verified object
    // until a complete current-scope replacement passes the exact public contract.
    if (action !== 'history' && !snapshotAction) setView(null)
    if (action === 'transactions' && cursor === null) {
      setTransactionFeed(previousFeed)
      setSelectedTransaction(null)
      setTransactionsLoaded(false)
    }
    try {
      if (action === 'history') {
        let feed = createAdminCardTimelineFeed(timelineScope)
        let next: string | null = null
        do {
          const wire = await productionApi.cardTimeline(
            DEFAULT_API,
            capturedToken,
            tenantId,
            id,
            next ?? undefined,
            controller?.signal,
          )
          if (!acceptsCurrentCompletion()) return
          const page = parseAdminCardTimelinePage(wire)
          feed = appendAdminCardTimelinePage(feed, page, next, timelineScope)
          next = feed.nextCursor
        } while (next !== null)
        if (acceptsCurrentCompletion()) {
          setView({
            kind: 'TIMELINE',
            value: [...feed.events],
            empty: feed.events.length === 0,
            truncated: feed.truncated,
          })
        }
        return
      }
      let value: unknown
      if (action === 'read') value = await productionApi.cardSnapshot(DEFAULT_API, capturedToken, tenantId, id, controller?.signal)
      if (action === 'balance') value = await productionApi.cardBalanceSnapshot(DEFAULT_API, capturedToken, tenantId, id, controller?.signal)
      if (action === 'limits') value = await productionApi.cardLimitsSnapshot(DEFAULT_API, capturedToken, tenantId, id, controller?.signal)
      if (action === 'transactions') value = await productionApi.cardTransactions(DEFAULT_API, capturedToken, tenantId, id, transactionQuery, cursor ?? undefined, controller?.signal)
      if (action === 'freeze') {
        await productionApi.freezeCard(DEFAULT_API, capturedToken, tenantId, id)
        if (!acceptsCurrentCompletion()) return
        value = await productionApi.cardSnapshot(DEFAULT_API, capturedToken, tenantId, id)
      }
      if (action === 'unfreeze') {
        await productionApi.unfreezeCard(DEFAULT_API, capturedToken, tenantId, id)
        if (!acceptsCurrentCompletion()) return
        value = await productionApi.cardSnapshot(DEFAULT_API, capturedToken, tenantId, id)
      }
      if (acceptsCurrentCompletion()) {
        if (action === 'transactions') {
          const page = parseAdminCardTransactionPage(value, transactionQuery)
          setTransactionFeed(appendAdminCardTransactionPage(previousFeed, page, cursor, transactionScope))
          setTransactionsLoaded(true)
        } else {
          setView(parseCardWorkspaceResponse(
            action === 'freeze' || action === 'unfreeze' ? 'read' : action,
            value,
            id,
            source === 'TEST' ? 'TEST' : 'SANDBOX',
          ))
        }
      }
    } catch (error) {
      if (acceptsCurrentCompletion()) {
        if (snapshotAction) {
          const policy = adminCardSnapshotFailurePolicy(error)
          if (!policy.retainSnapshot) setView(null)
          setError(policy.retainSnapshot
            ? 'Card snapshot is temporarily unavailable; the last verified current-scope object remains unchanged'
            : 'Card snapshot could not be verified for the current Admin scope')
          if (policy.invalidateSession) {
            setError('')
            invalidateSessionRef.current(capturedToken)
          }
        } else {
          if (action === 'history' && cardTimelineShouldClearSnapshot(error)) setView(null)
          setError(cardWorkspaceErrorText(error))
        }
        if (action === 'history' && cardTimelineShouldInvalidateSession(error)) {
          invalidateSessionRef.current(capturedToken)
        }
      }
    } finally {
      if (acceptsCurrentCompletion()) setBusy('')
    }
  }

  const selectTransaction = async (transactionId: string) => {
    if (!scopeIsCurrent || !workspaceReadAllowed) return
    const id = cardId.trim()
    if (!id || !visibleTransactionFeed.transactions.some((transaction) => transaction.id === transactionId)) {
      abortCurrentRequest(transactionAbort)
      invalidateRequests(requestGate.current)
      setSelectedTransaction(null)
      setBusy('')
      setError('交易详情不属于当前 Card 与筛选结果')
      return
    }
    const requestScope = cardTransactionDetailScope(session.user.id, session.expiresAt, tenantId, source, id, transactionQuery, transactionId)
    const ticket = beginRequest(requestGate.current, requestScope)
    const controller = replaceRequestAbort(transactionAbort)
    setBusy('transaction-detail')
    setError('')
    setSelectedTransaction(null)
    try {
      const value = await productionApi.cardTransaction(DEFAULT_API, session.accessToken, tenantId, id, transactionId, controller.signal)
      if (acceptsMountedResponse(mounted.current, requestGate.current, ticket, requestScope)) {
        setSelectedTransaction(parseAdminCardTransactionDetail(value, transactionId, transactionQuery))
      }
    } catch (error) {
      if (acceptsMountedResponse(mounted.current, requestGate.current, ticket, requestScope)) setError(cardWorkspaceErrorText(error))
    } finally {
      if (acceptsMountedResponse(mounted.current, requestGate.current, ticket, requestScope)) setBusy('')
    }
  }

  useEffect(() => {
    stateScope.current = baseScope
    setCardId('')
    setView(null)
    setTransactionFeed(createCardTransactionFeed(cardTransactionCollectionScope(session.user.id, session.expiresAt, tenantId, source, '', transactionQuery)))
    setSelectedTransaction(null)
    setTransactionsLoaded(false)
    setError('')
    setBusy('')
  }, [baseScope])

  const changeCardId = (next: string) => {
    abortCurrentRequest(transactionAbort)
    invalidateRequests(requestGate.current)
    setCardId(next)
    setView(null)
    setTransactionFeed(createCardTransactionFeed(cardTransactionCollectionScope(session.user.id, session.expiresAt, tenantId, source, next.trim(), transactionQuery)))
    setSelectedTransaction(null)
    setTransactionsLoaded(false)
    setError('')
    setBusy('')
  }
  const changeTransactionQuery = (patch: Partial<AdminCardTransactionQuery>) => {
    const next = { ...transactionQuery, ...patch }
    abortCurrentRequest(transactionAbort)
    invalidateRequests(requestGate.current)
    setTransactionQuery(next)
    setTransactionFeed(createCardTransactionFeed(cardTransactionCollectionScope(session.user.id, session.expiresAt, tenantId, source, cardId.trim(), next)))
    setSelectedTransaction(null)
    setTransactionsLoaded(false)
    setError('')
    setBusy('')
  }
  const changeTransactionStatus = (status: AdminCardTransactionQuery['status']) => {
    const type = transactionQuery.type
    changeTransactionQuery({
      status,
      ...(status !== 'ALL' && type && ADMIN_CARD_TRANSACTION_STATUS_BY_TYPE[type] !== status ? { type: undefined } : {}),
    })
  }
  const changeTransactionType = (type: AdminCardTransactionQuery['type']) => {
    const status = transactionQuery.status
    changeTransactionQuery({
      type,
      ...(type && status !== 'ALL' && ADMIN_CARD_TRANSACTION_STATUS_BY_TYPE[type] !== status ? { status: 'ALL' as const } : {}),
    })
  }
  const description = display.view?.truncated
    ? 'Data Source: Railway Backend · 已读取最多 10 页/250 条结构校验事件；服务端仍有后续数据'
    : 'Data Source: Railway Backend · 仅显示通过结构与归属校验的 5 个公开事件字段'
  const hasTransactionResults = visibleTransactionFeed.transactions.length > 0
  return <><PageHeading title={mode === 'card' ? 'Card Center' : 'Card History'} tenant={tenantId} source={source} busy={Boolean(display.busy)} disabled={!workspaceReadAllowed} description={mode === 'history' ? `${tenantId} · 手动刷新只有在全部页面通过合同校验后才原子替换最后 verified snapshot。` : `${tenantId} · 详情、余额、限额只读取持久化 snapshot；瞬态失败保留最后 verified 对象。`} refresh={() => { if (scopeIsCurrent && workspaceReadAllowed) void run(mode === 'card' ? 'read' : 'history') }} />{runtimeConfig.previewReadOnly && <p role="status" data-card-read-prerequisites>当前租户 TEST 只读查询；以服务端真实响应显示结果、空态或错误，写入仍禁用。</p>}{mode === 'history' && !historySessionAllowed && <section className="unavailable" data-card-timeline-blocked="environment-or-session"><AlertTriangle /><div><h3>Card Timeline Gate Closed</h3><p>只允许当前有效的 SANDBOX 或 TEST Admin Session；不会向 UAT 或 PRODUCTION 发出请求。</p></div></section>}{mode === 'card' && !snapshotSessionAllowed && <section className="unavailable" data-card-snapshot-blocked="environment-session-or-tenant"><AlertTriangle /><div><h3>Card Snapshot Gate Closed</h3><p>只允许当前有效的 home-tenant SANDBOX 或 TEST Admin Session；不会向跨租户、UAT 或 PRODUCTION 发出请求。</p></div></section>}<section className="lookup-panel"><div><span>REAL CARD ID REQUIRED</span><h3>{mode === 'card' ? '卡片持久化快照与生命周期控制' : '卡片生命周期审计'}</h3><p>必须输入真实 Card ID；切换管理员会话、租户、环境、页面或 Card ID 会立即清除旧响应。</p></div><form onSubmit={(event) => { event.preventDefault(); if (scopeIsCurrent && workspaceReadAllowed) void run(mode === 'card' ? 'read' : 'history') }}><input value={display.cardId} disabled={!scopeIsCurrent} onChange={(event) => changeCardId(event.target.value)} placeholder="输入 Railway 数据库中的 Card ID" /><button disabled={!scopeIsCurrent || !workspaceReadAllowed || Boolean(display.busy)}><Search />查询</button></form>{mode === 'card' && <><div className="action-row"><button disabled={!scopeIsCurrent || !workspaceReadAllowed || !display.cardId || Boolean(display.busy)} onClick={() => void run('balance')}>读取余额快照</button><button disabled={!scopeIsCurrent || !workspaceReadAllowed || !display.cardId || Boolean(display.busy)} onClick={() => void run('limits')}>读取限额快照</button><button disabled={runtimeConfig.previewReadOnly || !scopeIsCurrent || !workspaceReadAllowed || !display.cardId || Boolean(display.busy)} onClick={() => void run('freeze')}>Freeze</button><button disabled={runtimeConfig.previewReadOnly || !scopeIsCurrent || !workspaceReadAllowed || !display.cardId || Boolean(display.busy)} onClick={() => void run('unfreeze')}>Unfreeze</button></div><div className="card-transaction-filters"><label>状态<select value={transactionQuery.status} disabled={Boolean(display.busy)} onChange={(event) => changeTransactionStatus(event.target.value as AdminCardTransactionQuery['status'])}><option value="ALL">ALL</option>{ADMIN_CARD_TRANSACTION_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}</select></label><label>类型<select value={transactionQuery.type ?? ''} disabled={Boolean(display.busy)} onChange={(event) => changeTransactionType(event.target.value ? event.target.value as AdminCardTransactionQuery['type'] : undefined)}><option value="">全部</option>{ADMIN_CARD_TRANSACTION_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</select></label><label>币种<input maxLength={3} value={transactionQuery.currency ?? ''} disabled={Boolean(display.busy)} onChange={(event) => changeTransactionQuery({ currency: event.target.value.toUpperCase() || undefined })} placeholder="USD" /></label><label>开始日期<input type="date" value={transactionQuery.from ?? ''} disabled={Boolean(display.busy)} onChange={(event) => changeTransactionQuery({ from: event.target.value || undefined })} /></label><label>结束日期<input type="date" value={transactionQuery.to ?? ''} disabled={Boolean(display.busy)} onChange={(event) => changeTransactionQuery({ to: event.target.value || undefined })} /></label><label>每页<select value={transactionQuery.limit} disabled={Boolean(display.busy)} onChange={(event) => changeTransactionQuery({ limit: Number(event.target.value) })}><option value={10}>10</option><option value={25}>25</option></select></label><button disabled={!scopeIsCurrent || !workspaceReadAllowed || !display.cardId || Boolean(display.busy)} onClick={() => void run('transactions')}>读取交易</button></div></>}</section>{display.error && <div className="inline-error page-error"><AlertTriangle />{display.error}</div>}{display.view?.empty && <section className="empty-state"><Search /><h3>NO CARD EVENTS</h3><p>当前 Card 没有可显示的公开生命周期事件。</p></section>}{display.view && !display.view.empty && (display.view.kind === 'TIMELINE' ? <DataCard section={{ title: 'Lifecycle Timeline', description, value: display.view.value }} query="" /> : <CardReadOnlyPanel view={display.view} description={description} />)}{mode === 'card' && hasTransactionResults && <CardTransactionsPanel feed={visibleTransactionFeed} selected={selectedTransaction} busy={Boolean(display.busy)} select={(transactionId) => void selectTransaction(transactionId)} next={() => { if (visibleTransactionFeed.nextCursor) void run('transactions', visibleTransactionFeed.nextCursor) }} />}{mode === 'card' && transactionsLoaded && !hasTransactionResults && visibleTransactionFeed.scope === collectionScope && display.busy !== 'transactions' && transactionFeed.scope === collectionScope && <section className="empty-state card-transaction-empty"><Search /><h3>NO CARD TRANSACTIONS</h3><p>当前筛选条件下没有可显示的公开交易。</p></section>}</>
}

type OperationsTab = 'wallet' | 'wallet-transactions' | 'digital-assets' | 'account-history' | 'treasury' | 'ledger' | 'operation' | 'user' | 'users' | 'trace' | 'support'

function OperationsWorkspace({ session, tenantId, onUnauthorized, invalidateSession, surface = 'operations', initialTraceId = '' }: { session: AdminSession; tenantId: string; onUnauthorized: () => void; invalidateSession: (expectedAccessToken: string) => void; surface?: 'operations' | 'funds'; initialTraceId?: string }) {
  const [tab, setTab] = useState<OperationsTab>(surface === 'funds' ? 'ledger' : 'wallet')
  const [lookup, setLookup] = useState('')
  const [selectedUser, setSelectedUser] = useState('')
  const [visitedUsers,setVisitedUsers]=useState(false)
  const [sections, setSections] = useState<DataSection[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [operationDetail, setOperationDetail] = useState<WalletOperationDetailState>(idleWalletOperationDetail)
  const source = session.user.environment as DataSource
  const requestScope = `${session.accessToken}\u0000${session.user.id}\u0000${session.expiresAt}\u0000${tenantId}\u0000${source}\u0000${surface}\u0000${tab}`
  const requestGate = useRef(createRequestGate(requestScope))
  syncRequestScope(requestGate.current, requestScope)
  const run = async () => {
    const ticket = beginRequest(requestGate.current, requestScope)
    if (tab === 'operation') {
      const operationId = lookup.trim()
      if (!operationId) {
        const missing = missingWalletOperationDetail()
        setBusy(missing.busy)
        setSections([...missing.sections])
        setError(missing.pageError)
        setOperationDetail(missing.detail)
        return
      }
      setBusy(true)
      setError('')
      setSections([])
      setOperationDetail(loadingWalletOperationDetail())
      try {
        const value = await productionApi.walletOperation(
          DEFAULT_API,
          session.accessToken,
          tenantId,
          operationId,
          source,
        )
        if (acceptsResponse(requestGate.current, ticket, requestScope)) {
          setOperationDetail(loadedWalletOperationDetail(value, {
            operationId,
            tenantId,
            environment: source,
          }))
        }
      } catch (error) {
        if (acceptsResponse(requestGate.current, ticket, requestScope)) setOperationDetail(failedWalletOperationDetail(error))
      } finally {
        if (acceptsResponse(requestGate.current, ticket, requestScope)) setBusy(false)
      }
      return
    }
    setBusy(true)
    setError('')
    setSections([])
    try {
      if (tab === 'user') {
        return
      } else {
        if (!lookup.trim()) throw new Error('请输入真实 Trace ID')
        const value = await productionApi.trace(DEFAULT_API, session.accessToken, tenantId, source, lookup.trim())
        if (acceptsResponse(requestGate.current, ticket, requestScope)) setSections([{ title: 'End-to-End Trace', description: 'Customer → Wallet → Card → Journal → Treasury → Settlement → Webhook → Audit', value }])
      }
    } catch (error) {
      if (acceptsResponse(requestGate.current, ticket, requestScope)) setError(errorText(error))
    } finally {
      if (acceptsResponse(requestGate.current, ticket, requestScope)) setBusy(false)
    }
  }
  useEffect(() => {
    invalidateRequests(requestGate.current)
    setLookup(tab === 'trace' && /^[A-Za-z0-9._:-]{8,128}$/.test(initialTraceId) ? initialTraceId : '')
    setOperationDetail(idleWalletOperationDetail())
    setSections([])
    setError('')
    setBusy(false)
  }, [tenantId, tab, source, surface]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (surface === 'operations' && /^[A-Za-z0-9._:-]{8,128}$/.test(initialTraceId)) {
      invalidateRequests(requestGate.current)
      setTab('trace'); setLookup(initialTraceId); setSections([]); setOperationDetail(idleWalletOperationDetail()); setError(''); setBusy(false)
    }
  }, [initialTraceId, surface])
  const switchTab = (next: OperationsTab) => {
    if(next==='users')setVisitedUsers(true)
    invalidateRequests(requestGate.current)
    setTab(next)
    setLookup('')
    setSections([])
    setError('')
    setBusy(false)
    setOperationDetail(idleWalletOperationDetail())
  }
  const placeholder = tab === 'operation' ? '真实 Wallet Operation ID' : '8–128 位 Trace ID'
  const lookupTab = tab === 'operation' || tab === 'trace'
  return <>
    {lookupTab && <PageHeading title="终端用户运营" tenant={tenantId} source={source} busy={busy} refresh={() => void run()} />}
    <div className="workspace-tabs" data-admin-surface={surface}>
      <button className={tab === 'wallet' ? 'active' : ''} onClick={() => switchTab('wallet')}>Wallet Operations</button>
      <button className={tab === 'wallet-transactions' ? 'active' : ''} onClick={() => switchTab('wallet-transactions')}>Wallet Transactions</button>
      {surface === 'funds' ? <>
        <button className={tab === 'digital-assets' ? 'active' : ''} onClick={() => switchTab('digital-assets')}>Digital Assets</button>
        <button className={tab === 'account-history' ? 'active' : ''} onClick={() => switchTab('account-history')}>Account History</button>
        <button className={tab === 'treasury' ? 'active' : ''} onClick={() => switchTab('treasury')}>Treasury & Reconciliation</button>
        <button className={tab === 'ledger' ? 'active' : ''} onClick={() => switchTab('ledger')}>Ledger</button>
      </> : <>
        <button className={tab === 'users' ? 'active' : ''} onClick={() => switchTab('users')}>用户目录</button>
        <button className={tab === 'operation' ? 'active' : ''} onClick={() => switchTab('operation')}>Operation Detail</button>
        <button className={tab === 'user' ? 'active' : ''} onClick={() => switchTab('user')}>User / KYC</button>
        <button className={tab === 'trace' ? 'active' : ''} onClick={() => switchTab('trace')}>Trace ID</button>
        <button className={tab === 'support' ? 'active' : ''} onClick={() => switchTab('support')}>客服工单与审计</button>
      </>}
    </div>
    {tab === 'wallet' && <WalletOperationsWorkspace session={session} tenantId={tenantId} />}
    {tab === 'wallet-transactions' && <WalletTransactionsWorkspace session={session} tenantId={tenantId} onUnauthorized={onUnauthorized} />}
    {tab === 'digital-assets' && surface === 'funds' && <DigitalAssetFundsWorkspace session={session} tenantId={tenantId} invalidateSession={invalidateSession} />}
    {tab === 'account-history' && surface === 'funds' && <WalletAccountHistoryWorkspace session={session} tenantId={tenantId} invalidateSession={invalidateSession} />}
    {tab === 'treasury' && surface === 'funds' && <TreasuryReconciliationWorkspace session={session} tenantId={tenantId} runtimeEnvironment={runtimeConfig.environment} invalidateSession={invalidateSession} />}
    {tab === 'ledger' && surface === 'funds' && <LedgerWorkspace session={session} tenantId={tenantId} invalidateSession={invalidateSession} />}
    {lookupTab && <section className="lookup-panel compact"><input value={lookup} onChange={(event) => setLookup(event.target.value)} placeholder={placeholder} /><button disabled={busy} onClick={() => void run()}><ChevronRight />查询</button></section>}
    {(tab==='users'||visitedUsers)&&<div hidden={tab!=='users'} data-read-workspace="users"><FullAdminReadWorkspace session={session} tenantId={tenantId} page="users" isActive={tab==='users'} onUnauthorized={onUnauthorized} onSelectUser={userId => { setSelectedUser(userId); switchTab('user') }}/></div>}
    {tab==='user'&&visitedUsers&&selectedUser&&<button type="button" onClick={()=>switchTab('users')}>返回用户目录原记录</button>}
    {tab === 'user' && <AdminKycPanel session={session} tenantId={tenantId} runtimeEnvironment={runtimeConfig.environment} readKyc={productionApi.adminKyc} invalidateSession={invalidateSession} initialUserId={selectedUser} />}
    {tab === 'support' && <SupportReadWorkspace session={session} tenantId={tenantId} invalidateSession={invalidateSession} />}
    {error && <div className="inline-error page-error"><AlertTriangle />{error}</div>}
    {operationDetail.status === 'LOADING' && <Loading />}
    {operationDetail.status === 'NOT_FOUND' && <section className="empty-state"><Search /><h3>WALLET OPERATION NOT FOUND</h3><p>{operationDetail.message}</p></section>}
    {operationDetail.status === 'CONTRACT_ERROR' && <div className="inline-error page-error"><AlertTriangle />Backend Wallet Operation contract error · {operationDetail.message}</div>}
    {operationDetail.status === 'ERROR' && <div className="inline-error page-error"><AlertTriangle />{operationDetail.message}</div>}
    {operationDetail.status === 'SUCCESS' && <>
      <DataCard section={{ title: 'Wallet Operation', description: `${source} · Validated operation identity, status, asset and amount`, value: [operationDetail.value.operation] }} query="" />
      <DataCard section={{ title: 'Wallet Accounts', description: 'Validated source and destination account summary', value: operationDetail.value.accounts }} query="" />
      <DataCard section={{ title: 'Journal Summary', description: 'Validated journal and entry counts; raw entries are not rendered', value: operationDetail.value.journals }} query="" />
      <DataCard section={{ title: 'Treasury Summary', description: 'Validated treasury position for the operation asset', value: operationDetail.value.treasury ? [operationDetail.value.treasury] : [] }} query="" />
    </>}
    {tab === 'trace' && (busy && !sections.length ? <Loading /> : sections.map((section) => <DataCard key={section.title} section={section} query="" />))}
  </>
}
