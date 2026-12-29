import { useState } from 'react'
import { productionApi, type AdminSession } from './productionApi'
import { runtimeConfig } from './runtimeConfig'
import { AdminKycPanel } from './AdminKycPanel'
import { LaunchReadOnlyAdmin } from './LaunchReadOnlyAdmin'

type Tab = 'users' | 'kyc' | 'support'
type Props = { session: AdminSession; onLogout: () => void; invalidateSession: (token: string) => void }

export function B10Workspace({ session, onLogout, invalidateSession }: Props) {
  const [tab, setTab] = useState<Tab>('users')
  const identity = JSON.stringify([session.user.id, session.user.tenantId, session.user.environment,
    session.expiresAt, [...session.user.permissions].sort()])
  return <>
    <header className="topbar"><h1>FastLink 用户与客服工作台</h1><button onClick={onLogout}>退出登录</button></header>
    <nav aria-label="本批后台页面" className="workspace-tabs">
      {([['users', '用户管理'], ['kyc', 'KYC 审核'], ['support', '客服工单与卡查询']] as const).map(([value, label]) =>
        <button key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>{label}</button>)}
    </nav>
    <p>当前租户：{session.user.tenantId} · {session.user.environment}。页面可见不代表服务端已授予操作权限。</p>
    {tab === 'support'
      ? <LaunchReadOnlyAdmin key={`support:${identity}`} session={session} onLogout={onLogout} invalidateSession={invalidateSession} />
      : <main key={`${tab}:${identity}`} className="page-content">
        <h2>{tab === 'users' ? '用户状态查询' : 'KYC 状态与审核入口'}</h2>
        <AdminKycPanel session={session} tenantId={session.user.tenantId} runtimeEnvironment={runtimeConfig.environment}
          readKyc={productionApi.adminKyc} invalidateSession={invalidateSession} />
        <p role="status">{tab === 'users'
          ? '已接既有最小用户/KYC查询。完整用户详情、创建和停用尚未取得本批真实身份权限证明。'
          : '审核写入仍受权限停点约束；未发送批准或拒绝操作。'}</p>
        {tab === 'kyc' && <fieldset disabled><legend>审核操作（权限闭包待批准）</legend>
          <button>批准 KYC</button><button>拒绝 KYC</button>
        </fieldset>}
      </main>}
  </>
}
