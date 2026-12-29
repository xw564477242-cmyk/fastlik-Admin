import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const root=path.dirname(fileURLToPath(import.meta.url)),out=path.join(root,'admin-release-candidate')
const result=JSON.parse(await fs.readFile(path.join(out,'BUILD-RESULT.json'),'utf8'))
const modules=path.join(out,'modules')
const {restoredAdminReadAllowed}=await import(pathToFileURL(path.join(modules,'admin-restored-read-routing.mjs')))
const prefix='/admin/tenants/b9_tenant_A_20261016/users/fl_account_customer_A_20261031'
test('compiled two new GET paths accept only the fixed tenant and required TEST query',()=>{
 for(const kind of ['profile','security']){
  assert.equal(restoredAdminReadAllowed(prefix+'/'+kind+'?environment=TEST','GET'),true)
  for(const target of [prefix+'/'+kind,prefix+'/'+kind+'?environment=SANDBOX',
   prefix+'/'+kind+'?environment=TEST&environment=TEST',prefix+'/'+kind+'?environment=TEST&tenantId=other',
   prefix.replace('b9_tenant_A_20261016','other_tenant')+'/'+kind+'?environment=TEST'])
   assert.equal(restoredAdminReadAllowed(target,'GET'),false)
  for(const method of ['POST','PATCH','PUT','DELETE'])
   assert.equal(restoredAdminReadAllowed(prefix+'/'+kind+'?environment=TEST',method),false)
 }
})
test('complete generated package resolves its module imports and preserves deployed worker/window/Access bytes',async()=>{
 const names=(await fs.readdir(modules)).sort()
 assert.deepEqual(names,['admin-inline-public.mjs','admin-release-identity.mjs','admin-restored-read-routing.mjs','safe-preview-diagnostics.mjs','worker.js'])
 for(const name of names){
  const bytes=await fs.readFile(path.join(modules,name)),entry=result.files.find(f=>f.name===name)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256)
  assert.equal(bytes.length,entry.bytes)
  for(const [,relative] of bytes.toString().matchAll(/(?:from\s*|import\s*)['"](\.\/[^'"]+)['"]/g))
   assert.ok(names.includes(relative.slice(2)))
 }
 for(const name of ['worker.js','safe-preview-diagnostics.mjs'])
  assert.deepEqual(await fs.readFile(path.join(modules,name)),await fs.readFile(path.join(result.base,name)))
 const worker=await fs.readFile(path.join(modules,'worker.js'),'utf8')
 assert.ok(worker.includes('restoredAdminReadAllowed'))
 assert.ok(worker.includes('windowResponse(request, env)'))
 assert.ok(worker.includes('previewAccess(request, env)'))
})
test('built UI contains the actual two manual read actions and assets served by the full inline module',async()=>{
 const {inlineAssetManifest,fetchInlineAsset}=await import(pathToFileURL(path.join(modules,'admin-inline-public.mjs')))
 assert.deepEqual(inlineAssetManifest,result.publicAssets)
 for(const asset of Object.keys(inlineAssetManifest)){
  const response=fetchInlineAsset(new Request('https://offline.invalid'+asset))
  assert.equal(response.status,200)
  const bytes=Buffer.from(await response.arrayBuffer())
  assert.equal(createHash('sha256').update(bytes).digest('hex'),inlineAssetManifest[asset].sha256)
  if(asset.endsWith('.js')){
   const code=bytes.toString()
   assert.ok(code.includes('读取脱敏资料'))
   assert.ok(code.includes('读取安全事件'))
   assert.ok(code.includes(result.identity.snapshot))
  }
 }
})
