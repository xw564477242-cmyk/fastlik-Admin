// New projection-change tests only. No SQL execution, native call or old-suite rerun.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import crypto from 'node:crypto'
const read=n=>fs.readFileSync(new URL(n,import.meta.url),'utf8'),hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const needle="'functionOid',p.oid,'functionSchema'",revised="'functionOid',p.oid::bigint,'functionSchema'"
const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v)
test('P01 patch changes only the same-valued OID projection in generator and two artifacts',()=>{
 const p=read('OID-CAST.patch'),targets=JSON.parse(read('PATCH-TARGETS.json')).targets
 assert.equal([...p.matchAll(/^--- /gm)].length,3)
 for(const [name,t] of Object.entries(targets)){
  const original=read('../hook-guard-continuation-20261101/'+name),result=original.replace(needle,revised)
  assert.equal(hash(original),t.originalSha256);assert.equal(hash(result),t.incrementalSha256);assert.equal(result.replace(revised,needle),original)
  const originalLine=original.split('\n')[t.line-1],changedLine=result.split('\n')[t.line-1]
  assert.ok(p.includes('@@ -'+t.line+',1 +'+t.line+',1 @@\n-'+originalLine+'\n+'+changedLine+'\n'))
  assert.equal(original.split(needle).length,2);assert.equal(result.split(revised).length,2)
 }
})
test('P02 real saved comparison proves all six normalized whole objects and owners exactly match',()=>{
 const c=JSON.parse(read('CLASSIFICATION.json')),r=c.receipt
 assert.equal(c.patchAllowed,true);assert.equal(c.status,'ONLY_OID_JSON_REPRESENTATION_DIFFERENCE')
 assert.equal(r.expectedCount,6);assert.equal(r.actualCount,6);assert.equal(r.totalItems,6);assert.equal(r.truncated,false);assert.deepEqual(r.missingHooks,[]);assert.deepEqual(r.extraHooks,[])
 for(const i of r.items){assert.equal(i.eventOwner.actual,i.eventOwner.expected);assert.equal(i.fields.length,11);assert.equal(typeof i.actualRaw.functionOid,'string');assert.equal(typeof i.expected.functionOid,'number');assert.equal(canonical({...i.actualRaw,functionOid:Number(i.actualRaw.functionOid)}),canonical(i.expected));assert.equal(canonical(i.actualNormalized),canonical(i.expected));assert.deepEqual(i.fields.filter(f=>!f.equalRaw).map(f=>f.field),['functionOid'])}
})
test('P03 OID conversion does not normalize any other metadata or owner drift',()=>{
 const i=JSON.parse(read('CLASSIFICATION.json')).receipt.items[0]
 for(const [k,v] of [['functionOwner','postgres'],['enabled','A'],['tags',['CREATE POLICY']]]){const changed={...i.actualRaw,[k]:v,functionOid:Number(i.actualRaw.functionOid)};assert.notEqual(canonical(changed),canonical(i.expected))}
 const sql=read('../hook-guard-continuation-20261101/guard.sql').replace(needle,revised)
 assert.ok(sql.includes("r.rolname<>'supabase_admin'"));assert.ok(sql.includes("THEN RAISE EXCEPTION 'EVENT_HOOK_SET_METADATA_OWNER_DRIFT'"));assert.ok(sql.includes('WATCHER_SHA256_CONFIG_UNAPPROVED_pgrst_ddl_watch'))
})
