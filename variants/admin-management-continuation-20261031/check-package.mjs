import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const root=path.dirname(fileURLToPath(import.meta.url)),report=JSON.parse(await fs.readFile(path.join(root,'BUILD-RESULT.json'),'utf8'))
const modules=path.join(root,'build/modules'),sha=b=>createHash('sha256').update(b).digest('hex')
test('only four item3 source overlays; paused account-security source and routes stay excluded',async()=>{
 assert.deepEqual(report.changes.map(f=>f.path).sort(),['src/LedgerWorkspace.tsx','src/SupportCasePanel.tsx','src/SupportReadWorkspace.tsx','src/ledgerReadDetail.ts'])
 for(const f of report.changes){
  assert.equal(sha(await fs.readFile(path.join(report.source,f.path))),f.sha256)
  assert.equal(sha(await fs.readFile(path.join(report.maintained,f.path))),f.sha256)
 }
 assert.ok(!report.sourceFiles.some(f=>/UserAccountSecurityReadPanel|adminUserSecurityContract/.test(f.path)))
 assert.ok(!(await fs.readFile(path.join(report.source,'src/FullAdminReadWorkspace.tsx'),'utf8')).includes('UserAccountSecurityReadPanel'))
 for(const f of ['worker.js','safe-preview-diagnostics.mjs','admin-restored-read-routing.mjs'])
  assert.deepEqual(await fs.readFile(path.join(modules,f)),await fs.readFile(path.join(report.base,'build/modules',f)))
})
test('complete five-module graph and inline assets contain new read-only controls, with no settings replacement',async()=>{
 const names=(await fs.readdir(modules)).sort();assert.equal(names.length,5)
 for(const f of report.moduleFiles){
  const b=await fs.readFile(path.join(modules,f.path));assert.equal(sha(b),f.sha256);assert.equal(b.length,f.bytes)
  for(const [,relative] of b.toString().matchAll(/(?:from\s*|import\s*)['"](\.\/[^'"]+)['"]/g))assert.ok(names.includes(relative.slice(2)))
 }
 const {fetchInlineAsset}=await import(pathToFileURL(path.join(modules,'admin-inline-public.mjs')))
 const script=Object.keys(report.publicAssets).find(p=>p.endsWith('.js'))
 const response=fetchInlineAsset(new Request('https://offline.invalid'+script));assert.equal(response.status,200)
 const code=await response.text();assert.equal(sha(code),report.publicAssets[script].sha256)
 for(const text of ['查看分录','查看该分录账户历史','返回工单列表并重新读取','查看该工单关联查询审计',report.identity.snapshot])assert.ok(code.includes(text),text)
 assert.ok(!code.includes('customer:security:read'));assert.ok(!code.includes('customer:profile:read'))
})
