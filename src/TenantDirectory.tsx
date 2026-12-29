import { useState } from 'react'
import type { Tenant } from './productionApi'

const PAGE_SIZE = 10

// Only a view over the caller's already-loaded public Tenant contract. No transport.
export function TenantDirectory({ tenants, busy, unverified, onOpen }: {
  tenants: readonly Tenant[]
  busy: boolean
  unverified: boolean
  onOpen: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const search = query.trim().toLocaleLowerCase()
  const matches = tenants.filter((tenant) => !search || [tenant.id, tenant.brandName, tenant.legalName, tenant.slug, tenant.status, tenant.environment]
    .some((value) => value.toLocaleLowerCase().includes(search)))
  const pageOffset = Math.min(offset, Math.max(0, Math.ceil(matches.length / PAGE_SIZE) - 1) * PAGE_SIZE)
  const rows = matches.slice(pageOffset, pageOffset + PAGE_SIZE)
  return <article className="panel data-panel">
    <div className="panel-title"><div><h3>Tenant Directory</h3><p>仅筛选、分页当前已加载的公开目录；不查询其他租户，不代表全平台目录。</p></div><span className="record-count">{unverified ? 'NOT VERIFIED' : `${matches.length} MATCHED / ${tenants.length} LOADED`}</span></div>
    <label>筛选已加载租户<input value={query} maxLength={100} disabled={busy || unverified} placeholder="ID、品牌、法定名称或 Slug" onChange={(event) => { setQuery(event.target.value); setOffset(0) }} /></label>
    {unverified ? <p role="status">尚未取得当前租户详情，不能将未验证结果视为空目录。</p> : <>
      {rows.length ? <div className="table-wrap"><table><thead><tr><th>品牌</th><th>法定名称</th><th>Slug</th><th>状态</th><th>环境</th><th>操作</th></tr></thead><tbody>{rows.map((tenant) => <tr key={tenant.id}><td>{tenant.brandName}</td><td>{tenant.legalName}</td><td>{tenant.slug}</td><td>{tenant.status}</td><td>{tenant.environment}</td><td><button className="primary-btn" disabled={busy} onClick={() => onOpen(tenant.id)}>查看详情</button></td></tr>)}</tbody></table></div> : <p role="status">当前已加载目录没有匹配项；未请求或生成其他记录。</p>}
      <div className="workspace-tabs"><button type="button" disabled={busy || pageOffset === 0} onClick={() => setOffset(Math.max(0, pageOffset - PAGE_SIZE))}>目录上一页</button><span>{rows.length ? `${pageOffset + 1}–${pageOffset + rows.length}` : '0'} / {matches.length}（已加载范围）</span><button type="button" disabled={busy || pageOffset + rows.length >= matches.length} onClick={() => setOffset(pageOffset + PAGE_SIZE)}>目录下一页</button></div>
    </>}
  </article>
}
