import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import Module,{createRequire} from 'node:module'
import ts from 'typescript'
import {createElement} from 'react'
import {act,create} from 'react-test-renderer'
import {parseUserSecurityView} from '../src/adminUserSecurityContract.ts'
globalThis.IS_REACT_ACT_ENVIRONMENT=true
const require=createRequire(import.meta.url),calls=[]
class ApiError extends Error{constructor(status){super('safe test error');this.status=status}}
const file=fileURLToPath(new URL('../src/UserAccountSecurityReadPanel.tsx',import.meta.url))
const compiled=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText
const componentModule=new Module(file)
componentModule.require=key=>key==='./productionApi'?{ApiError,apiRequest:(path,token,method,body,policy,signal)=>{
 let resolve,reject;const promise=new Promise((ok,no)=>{resolve=ok;reject=no});calls.push({path,method,signal,resolve,reject});return promise
}}:key==='./adminUserSecurityContract'?{parseUserSecurityView}:require(key)
componentModule._compile(compiled,file)
const {UserAccountSecurityReadPanel}=componentModule.exports
const tenantId='b9_tenant_A_20261016'
const session=(permissions=['admin:read','customer:profile:read','customer:security:read'])=>({accessToken:'unit-test-unusable-session',expiresAt:'2099-01-01T00:00:00Z',user:{id:'admin',tenantId,environment:'TEST',permissions}})
const profile={customerId:'user-A',tenantId,environment:'TEST',displayName:'Visible Name',firstName:null,lastName:null,emailMasked:'a***@example.com',emailVerification:'UNKNOWN',phoneVerification:'NOT_AVAILABLE',version:1,editableFields:['displayName']}
const props=(s,extra={})=>({session:s,tenantId,userId:'user-A',onUnauthorized(){},...extra})
const click=(tree,label)=>tree.root.findAllByType('button').find(b=>b.children.includes(label)).props.onClick()
const shown=tree=>JSON.stringify(tree.toJSON())
test('actual user detail panel never promotes admin:read to new read or write authority',async()=>{
 calls.length=0;let tree;await act(async()=>{tree=create(createElement(UserAccountSecurityReadPanel,props(session(['admin:read']))))})
 assert.ok(tree.root.findAllByType('button').every(b=>b.props.disabled));assert.equal(calls.length,0)
 assert.ok(!shown(tree).includes('type="submit"'));await act(async()=>tree.unmount())
})
test('actual panel binds replies to the exact session object and aborts on replacement',async()=>{
 calls.length=0;const s=session();let tree;await act(async()=>{tree=create(createElement(UserAccountSecurityReadPanel,props(s)))})
 await act(async()=>{void click(tree,'读取脱敏资料')});await act(async()=>calls[0].resolve(JSON.stringify(profile)))
 assert.ok(shown(tree).includes('Visible Name'))
 await act(async()=>{void click(tree,'读取脱敏资料')});const pending=calls[1]
 await act(async()=>tree.update(createElement(UserAccountSecurityReadPanel,props({...s}))))
 assert.equal(pending.signal.aborted,true);assert.ok(!shown(tree).includes('Visible Name'))
 await act(async()=>pending.resolve(JSON.stringify(profile)));assert.ok(!shown(tree).includes('Visible Name'));await act(async()=>tree.unmount())
})
test('actual panel distinguishes authorized empty events from service failure and clears 401 data',async()=>{
 calls.length=0;let invalid=0,tree;const s=session();const p=props(s,{onUnauthorized(){invalid++}})
 await act(async()=>{tree=create(createElement(UserAccountSecurityReadPanel,p))})
 await act(async()=>{void click(tree,'读取安全事件')});await act(async()=>calls[0].resolve(JSON.stringify({customerId:'user-A',tenantId,environment:'TEST',isActive:true,events:[],truncated:false})))
 assert.ok(shown(tree).includes('EMPTY'))
 await act(async()=>{void click(tree,'读取安全事件')});await act(async()=>calls[1].reject(new ApiError(503)))
 assert.ok(!shown(tree).includes('EMPTY'));assert.ok(shown(tree).includes('尚未启用'))
 await act(async()=>{void click(tree,'读取脱敏资料')});await act(async()=>calls[2].reject(new ApiError(401)))
 assert.equal(invalid,1);assert.ok(!shown(tree).includes('Visible Name'));await act(async()=>tree.unmount())
})
