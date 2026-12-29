import { afterEach, expect, it, mock } from 'bun:test'
import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { parseSupportCase, parseSupportList } from '../src/supportCaseContract'
import { launchAdminRequestAllowed } from '../src/launchReadOnlyContract'
mock.module('../src/runtimeConfig',()=>({runtimeConfig:{environment:'TEST',apiUrl:'/api',buildSha:'B2-candidate'}}))
const { SupportCasePanel } = await import('../src/SupportCasePanel')
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.window={setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout} as any
const trace='trace-card-123'
const reference=JSON.stringify({version:1,tenantId:'tenant-1',environment:'TEST',traceId:trace})
const session={accessToken:'synthetic-b2-session',expiresAt:'2099-01-01T00:00:00Z',user:{id:'admin-1',tenantId:'tenant-1',environment:'TEST',roles:['SUPPORT'],permissions:['admin:read','admin:write','support:cases:read','support:cases:create','support:cases:manage']}} as any
const row={version:1,id:'case-1',tenantId:'tenant-1',environment:'TEST',traceId:trace,reason:'QUERY_UNAVAILABLE',status:'OPEN',createdBy:'admin-1',assignedTo:'admin-1',resolution:null,createdAt:'2026-10-12T00:00:00Z',updatedAt:'2026-10-12T00:00:00Z',closedAt:null}
let tree: ReactTestRenderer | null=null
const original=globalThis.fetch
const flush=()=>new Promise(resolve=>setTimeout(resolve,0))
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=null;globalThis.fetch=original})
const mount=async(s=session,scope='scope-tenant-1')=>{await act(async()=>{tree=create(createElement(SupportCasePanel,{session:s,reference,scope,invalidateSession:()=>{}}));await flush()})}
const button=(name:string)=>tree!.root.findAllByType('button').find(b=>b.children.join('')===name)!
const click=async(name:string)=>{await act(async()=>{button(name).props.onClick();await flush()})}

it('adds only exact support routes and keeps card/funds mutations blocked',()=>{
  expect(launchAdminRequestAllowed('/admin/tenants/tenant-1/support-cases','POST')).toBe(true)
  expect(launchAdminRequestAllowed('/admin/tenants/tenant-1/support-cases/case-1','PATCH')).toBe(true)
  expect(launchAdminRequestAllowed('/admin/tenants/tenant-1/support-cases?traceId=trace-card-123')).toBe(true)
  for(const path of ['/admin/tenants/tenant-1/support-cases?tenantId=tenant-2','/admin/tenants/tenant-1/support-cases/case-1/reopen','/admin/tenants/tenant-1/cards/card-1/freeze','/admin/tenants/tenant-1/wallet/deposits']){
    for(const method of ['POST','PATCH','DELETE','GET'])expect(launchAdminRequestAllowed(path,method)).toBe(false)
  }
})
it('rejects foreign scopes, additional response fields and inconsistent closure',()=>{
  expect(parseSupportCase(row,'tenant-1','TEST',trace).id).toBe('case-1')
  for(const bad of [{...row,tenantId:'tenant-2'},{...row,environment:'SANDBOX'},{...row,secret:'synthetic-forbidden-field'},{...row,status:'CLOSED'},{...row,version:0}])
    expect(()=>parseSupportCase(bad,'tenant-1','TEST',trace)).toThrow()
  expect(()=>parseSupportList({records:[row,row],truncated:false},'tenant-1','TEST',trace)).toThrow()
})
it('mounts creation, query, management and closure against the actual API client',async()=>{
  let stored={...row}; const calls:{url:string;method:string;body:any}[]=[]
  globalThis.fetch=(async(url:any,init:any)=>{
    const method=init.method??'GET'; const body=init.body?JSON.parse(init.body):undefined;calls.push({url:String(url),method,body})
    if(method==='PATCH')stored={...stored,...body,version:stored.version+1,closedAt:body.status==='CLOSED'?'2026-10-12T01:00:00Z':null}
    return Response.json(method==='GET'?{records:[stored],truncated:false}:stored)
  }) as typeof fetch
  await mount();await click('创建客服工单');expect(JSON.stringify(tree!.toJSON())).toContain('case-1')
  await click('查询客服工单');await click('接手处置');expect(JSON.stringify(tree!.toJSON())).toContain('IN_PROGRESS')
  await click('转交并关闭');expect(JSON.stringify(tree!.toJSON())).toContain('CLOSED')
  expect(calls.map(c=>c.method)).toEqual(['POST','GET','PATCH','PATCH'])
  expect(calls[0].body).toEqual({traceId:trace,reason:'QUERY_UNAVAILABLE'})
  for(const call of calls)expect(JSON.stringify(call.body ?? {})).not.toContain('operatorId')
  expect(button('接手处置').props.disabled).toBe(true)
})
it('does not grant support actions to a generic admin or platform wildcard',async()=>{
  let calls=0;globalThis.fetch=(async()=>{calls++;throw new Error('unexpected fetch')}) as typeof fetch
  await mount({...session,user:{...session.user,permissions:['admin:read','admin:write','*']}})
  expect(button('创建客服工单').props.disabled).toBe(true);expect(button('查询客服工单').props.disabled).toBe(true)
  await click('创建客服工单');expect(calls).toBe(0)
})
it('rejects a foreign reference before the API client is called',async()=>{
  let calls=0;globalThis.fetch=(async()=>{calls++;throw new Error('unexpected fetch')}) as typeof fetch
  await mount({...session,user:{...session.user,tenantId:'tenant-2'}},'scope-tenant-2');await click('创建客服工单')
  expect(calls).toBe(0);expect(JSON.stringify(tree!.toJSON())).toContain('未确认成功')
})
it('clears cases on session/scope switch and discards a late previous response',async()=>{
  let resolve:(value:Response)=>void=()=>{};globalThis.fetch=(()=>new Promise<Response>(r=>{resolve=r})) as typeof fetch
  await mount();await click('查询客服工单')
  await act(async()=>{tree!.update(createElement(SupportCasePanel,{session:{...session,accessToken:'synthetic-other-session',user:{...session.user,tenantId:'tenant-2'}},reference:JSON.stringify({version:1,tenantId:'tenant-2',environment:'TEST',traceId:trace}),scope:'scope-tenant-2',invalidateSession:()=>{}}));await flush()})
  await act(async()=>{resolve(Response.json({records:[row],truncated:false}));await flush()})
  expect(JSON.stringify(tree!.toJSON())).not.toContain('case-1')
})
it('hides a case immediately when dedicated permissions are removed',async()=>{
  globalThis.fetch=(async()=>Response.json({records:[row],truncated:false})) as typeof fetch
  await mount();await click('查询客服工单');expect(JSON.stringify(tree!.toJSON())).toContain('case-1')
  await act(async()=>{tree!.update(createElement(SupportCasePanel,{session:{...session,user:{...session.user,permissions:['admin:read']}},reference,scope:'scope-tenant-1',invalidateSession:()=>{}}));await flush()})
  expect(JSON.stringify(tree!.toJSON())).not.toContain('case-1')
})
it('invalidates a 401 session and never displays raw error details',async()=>{
  let invalidated='';globalThis.fetch=(async()=>Response.json({message:'private internal details'},{status:401,headers:{'x-trace-id':'trace-safe-123'}})) as typeof fetch
  await act(async()=>{tree=create(createElement(SupportCasePanel,{session,reference,scope:'scope-tenant-1',invalidateSession:(token:string)=>{invalidated=token}}));await flush()})
  await click('创建客服工单');expect(invalidated).toBe(session.accessToken)
  expect(JSON.stringify(tree!.toJSON())).not.toContain('private internal details');expect(JSON.stringify(tree!.toJSON())).toContain('trace-safe-123')
})
it('does not show expired-session records or make new requests',async()=>{
  let calls=0;globalThis.fetch=(async()=>{calls++;return Response.json(row)}) as typeof fetch
  await mount({...session,expiresAt:'2020-01-01T00:00:00Z'});await click('创建客服工单')
  expect(calls).toBe(0);expect(JSON.stringify(tree!.toJSON())).not.toContain('case-1')
})
