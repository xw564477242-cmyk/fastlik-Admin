import {afterEach, expect, it, mock} from 'bun:test'
import {createElement} from 'react'
import {act, create, type ReactTestRenderer} from 'react-test-renderer'
import {launchAdminRequestAllowed, parseSupportReference, parseSupportAudit, localDisposition} from '../src/launchReadOnlyContract'
mock.module('../src/runtimeConfig',()=>({runtimeConfig:{environment:'TEST',apiUrl:'/api',buildSha:'candidate'}}))
const {LaunchReadOnlyAdmin}=await import('../src/LaunchReadOnlyAdmin')
const {productionApi}=await import('../src/productionApi')
globalThis.IS_REACT_ACT_ENVIRONMENT=true
globalThis.window={setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout} as any
const reference={version:1,tenantId:'tenant-1',environment:'TEST',traceId:'trace-123456'} as const
const audit={...reference,status:'FOUND',truncated:false,records:[{id:'audit-1',occurredAt:'2026-10-12T00:00:00Z',outcome:'ERROR',statusCode:503}]} as const
const session={accessToken:'synthetic-admin-token',expiresAt:'2099-01-01T00:00:00Z',user:{id:'admin-1',tenantId:'tenant-1',environment:'TEST',permissions:['admin:read'],roles:['ADMIN']}} as any
const originalFetch=globalThis.fetch
let tree:ReactTestRenderer|null=null
const flush=()=>new Promise(resolve=>setTimeout(resolve,0))
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=null;globalThis.fetch=originalFetch})
it('blocks card/fund writes and all historical provider GET entry points',()=>{
  expect(launchAdminRequestAllowed('/admin/auth/login','POST')).toBe(true)
  expect(launchAdminRequestAllowed('/admin/tenants/tenant-1/cards/card-1/snapshot')).toBe(true)
  for(const path of ['/admin/tenants/tenant-1/cards/card-1/freeze','/admin/tenants/tenant-1/cards/card-1/balance','/admin/tenants/tenant-1/cards/card-1/cvv','/admin/tenants/tenant-1/cards/virtual','/admin/tenants/tenant-1/ledger/accounts']){
    expect(launchAdminRequestAllowed(path,'POST')).toBe(false);expect(launchAdminRequestAllowed(path)).toBe(false)
  }
})
it('rejects cross-tenant/environment references and unknown/secret response fields',()=>{
  expect(parseSupportReference(JSON.stringify(reference),'tenant-1','TEST')).toEqual(reference)
  expect(()=>parseSupportReference(JSON.stringify(reference),'tenant-2','TEST')).toThrow()
  expect(()=>parseSupportReference(JSON.stringify(reference),'tenant-1','PRODUCTION')).toThrow()
  expect(()=>parseSupportAudit(JSON.stringify({...audit,secret:'bad'}),reference)).toThrow()
  expect(()=>parseSupportAudit(JSON.stringify({...audit,records:[{...audit.records[0],actorId:'secret'}]}),reference)).toThrow()
  expect(()=>parseSupportAudit(JSON.stringify({...audit,status:'NO_RECORDS'}),reference)).toThrow()
})
it('produces local disposition without claiming persisted closure',()=>{
  const result=localDisposition(parseSupportAudit(JSON.stringify(audit),reference),'admin-1','ESCALATED')
  expect(result.persisted).toBe(false);expect(result.kind).toBe('LOCAL_SUPPORT_DISPOSITION')
  expect(JSON.stringify(result)).not.toContain('synthetic-admin-token')
})
it('mounts real read-only workbench, validates audit and hides it on session switch',async()=>{
  const calls:string[]=[]
  globalThis.fetch=(async(url:any)=>{calls.push(String(url));return Response.json(audit)}) as typeof fetch
  await act(async()=>{tree=create(createElement(LaunchReadOnlyAdmin,{session,onLogout:()=>{},invalidateSession:()=>{}}));await flush()})
  await act(async()=>{tree!.root.findByType('textarea').props.onChange({target:{value:JSON.stringify(reference)}})})
  await act(async()=>{tree!.root.findAllByType('button').find(b=>b.children.join('').includes('查询Trace'))!.props.onClick();await flush()})
  expect(calls).toEqual(['/api/admin/tenants/tenant-1/operations/card-support/trace-123456'])
  expect(JSON.stringify(tree!.toJSON())).toContain('audit-1')
  expect(JSON.stringify(tree!.toJSON())).toContain('未写入服务端工单')
  await act(async()=>{tree!.update(createElement(LaunchReadOnlyAdmin,{session:{...session,accessToken:'other-token',user:{...session.user,tenantId:'tenant-2'}},onLogout:()=>{},invalidateSession:()=>{}}));await flush()})
  expect(JSON.stringify(tree!.toJSON())).not.toContain('audit-1')
  expect(tree!.root.findByType('textarea').props.value).toBe('')
})
it('does not fetch when a historical card mutation API is called',async()=>{
  let calls=0;globalThis.fetch=(async()=>{calls++;throw new Error('unexpected network')}) as typeof fetch
  await expect(productionApi.freezeCard('/api','synthetic','tenant-1','card-1')).rejects.toThrow('只读')
  expect(calls).toBe(0)
})
it('never submits a cross-tenant customer reference from the mounted workbench',async()=>{
  let calls=0;globalThis.fetch=(async()=>{calls++;throw new Error('unexpected network')}) as typeof fetch
  await act(async()=>{tree=create(createElement(LaunchReadOnlyAdmin,{session,onLogout:()=>{},invalidateSession:()=>{}}));await flush()})
  await act(async()=>{tree!.root.findByType('textarea').props.onChange({target:{value:JSON.stringify({...reference,tenantId:'tenant-2'})}})})
  await act(async()=>{tree!.root.findAllByType('button').find(b=>b.children.join('').includes('查询Trace'))!.props.onClick();await flush()})
  expect(calls).toBe(0);expect(JSON.stringify(tree!.toJSON())).toContain('合同不匹配')
})
it('renders a validated persisted card without enabling card write controls',async()=>{
  globalThis.fetch=(async()=>Response.json({id:'card-1',customerId:'customer-1',environment:'TEST',type:'VIRTUAL',status:'ACTIVE',maskedPan:'************4242',last4:'4242',expiryMonth:12,expiryYear:2030,currency:'USD',alias:'Existing card',createdAt:'2026-10-12T00:00:00.000Z',updatedAt:'2026-10-12T00:00:00.000Z'})) as typeof fetch
  await act(async()=>{tree=create(createElement(LaunchReadOnlyAdmin,{session,onLogout:()=>{},invalidateSession:()=>{}}));await flush()})
  await act(async()=>{tree!.root.findByType('input').props.onChange({target:{value:'card-1'}})})
  await act(async()=>{tree!.root.findAllByType('button').find(b=>b.children.join('').includes('读取卡快照'))!.props.onClick();await flush()})
  expect(JSON.stringify(tree!.toJSON())).toContain('Existing card')
  expect(tree!.root.findAllByType('button').map(b=>b.children.join('')).join('|')).not.toContain('冻结')
})
