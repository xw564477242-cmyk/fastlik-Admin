// Only after the saved real diagnostic proves the owner's strict condition.
import fs from 'node:fs'
import crypto from 'node:crypto'
const root=new URL('.',import.meta.url),read=n=>fs.readFileSync(new URL(n,root),'utf8'),hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const r=JSON.parse(read('CLASSIFICATION.json'))
if(r.status!=='ONLY_OID_JSON_REPRESENTATION_DIFFERENCE'||r.patchAllowed!==true||r.receipt.items.length!==6||r.ownerDrift!==false)throw Error('REAL_DIAGNOSTIC_DOES_NOT_AUTHORIZE_PATCH')
const needle="'functionOid',p.oid,'functionSchema'",replacement="'functionOid',p.oid::bigint,'functionSchema'"
const parts=[],targets={}
for(const name of ['candidate.mjs','guard.sql','APPLY.sql']){
 const old=read('../hook-guard-continuation-20261101/'+name)
 if(old.split(needle).length!==2)throw Error('EXACTLY_ONE_PROJECTION_PER_ARTIFACT_REQUIRED')
 const lines=old.split('\n'),index=lines.findIndex(s=>s.includes(needle)),before=lines[index],after=before.replace(needle,replacement)
 const revised=old.replace(needle,replacement)
 if(revised.replace(replacement,needle)!==old)throw Error('NONPROJECTION_DELTA_REFUSED')
 parts.push('--- a/hook-guard-continuation-20261101/'+name+'\n+++ b/hook-guard-continuation-20261101/'+name+'\n@@ -'+(index+1)+',1 +'+(index+1)+',1 @@\n-'+before+'\n+'+after+'\n')
 targets[name]={originalSha256:hash(old),incrementalSha256:hash(revised),line:index+1,changedProjectionCount:1}
}
fs.writeFileSync(new URL('OID-CAST.patch',root),parts.join(''),{flag:'wx',mode:0o600})
fs.writeFileSync(new URL('PATCH-TARGETS.json',root),JSON.stringify({applied:false,realDiagnosticRequired:true,projectionOnly:true,targets},null,2)+'\n',{flag:'wx',mode:0o600})
console.log(JSON.stringify({status:'OFFLINE_PATCH_ONLY_NOT_APPLIED',targets}))
