import { test, expect } from 'bun:test'
import React from 'react'
import { create, act } from 'react-test-renderer'
Object.assign(globalThis, { window: { setTimeout, clearTimeout } })
const { B10Workspace } = await import('../src/B10Workspace')
const session = {
  accessToken: 'B10_OFFLINE_SYNTHETIC_NOT_A_CREDENTIAL', tokenType: 'Bearer' as const,
  expiresInSeconds: 60, expiresAt: new Date(Date.now()+60_000).toISOString(),
  user: {id:'admin_A',email:'admin@example.invalid',tenantId:'tenant_A',environment:'TEST' as const,
    roles:['TENANT_ADMIN'],permissions:['admin:read']},
}
test('new Admin shell mounts exact tabs without restoring old financial panels', () => {
  let renderer: ReturnType<typeof create>
  let calls = 0
  const prior = globalThis.fetch
  globalThis.fetch = (() => { calls++; throw new Error('UNEXPECTED_REQUEST') }) as typeof fetch
  try {
    act(() => { renderer = create(<B10Workspace session={session} onLogout={()=>{}} invalidateSession={()=>{}} />) })
    const nav = renderer!.root.findByProps({'aria-label':'本批后台页面'})
    expect(nav.findAllByType('button').map(b=>b.children.join(''))).toEqual(['用户管理','KYC 审核','客服工单与卡查询'])
    act(() => nav.findAllByType('button')[1].props.onClick())
    expect(renderer!.root.findByType('fieldset').props.disabled).toBe(true)
    expect(JSON.stringify(renderer!.toJSON())).not.toContain('TreasuryReconciliationWorkspace')
    expect(calls).toBe(0)
  } finally { act(()=>renderer!?.unmount()); globalThis.fetch=prior }
})
test('expired session disables the existing KYC lookup', () => {
  let renderer: ReturnType<typeof create>
  act(()=>{renderer=create(<B10Workspace session={{...session,expiresAt:'2020-01-01T00:00:00.000Z'}} onLogout={()=>{}} invalidateSession={()=>{}} />)})
  try {
    const form=renderer!.root.findByType('form')
    expect(form.findByType('button').props.disabled).toBe(true)
  } finally {act(()=>renderer!.unmount())}
})
