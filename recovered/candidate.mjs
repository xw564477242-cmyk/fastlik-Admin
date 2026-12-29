// Offline overlay only. Never imports a database client or executes generated SQL.
import fs from 'node:fs'
import crypto from 'node:crypto'
import {renderApply as inheritedApply,renderReadback} from '../dev-merged-candidate-20261101/sql-render.mjs'
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8')
export const sha=s=>crypto.createHash('sha256').update(s).digest('hex')
const receipt=JSON.parse(read('../readonly-hook-probe-20261101/CLASSIFICATION.json'))
if(sha(read('../readonly-hook-probe-20261101/CLASSIFICATION.json'))!=='9f5adf1ecdef5c46c6f049bb11cc2dc2d788296c25da08cb8d4c58bb433841e2')throw Error('SEALED_OBSERVATION_CHANGED')
export const expectedHooks=receipt.receipt.hooks.items.map(({tagsTotal,tagsTruncated,...x})=>x)
export const sourceProof={
 provenance:'Controller read official source; live MD5 equals source MD5. Live SHA256/proconfig NOT_VERIFIED until new approved transaction.',
 url:'https://github.com/supabase/postgres/blob/220751e04862f6023ba56871cc22fb81bc6f0954/migrations/schema-17.sql',
 commit:'220751e04862f6023ba56871cc22fb81bc6f0954',blob:'9df11100277a71237d94e75b2f28bf5efddb6efe',fileSha256:'1ad2a3687cc7bc41bae14fc807a7d09dc23e5cfb5331941a18269b402b318692',
 functions:{pgrst_ddl_watch:{oid:16563,bytes:729,sha256:'de987df746eb39647098459e7993bd8595e592969b0cd647828a3d13d37cffe0'},pgrst_drop_watch:{oid:16564,bytes:412,sha256:'791b41f0632fc86e0fc86a303ec0fd710c4e2ecf947a23422dae2b7a2c122f1d'}},
 behavior:'POLICY metadata may enter the two watchers; reviewed branches exclude POLICY notifications when pinned source and conservative parsing configuration hold. Four extension-only hooks excluded solely by tag intersection, not by matching official bodies.'
}
const lit=s=>"'"+s.replaceAll("'","''")+"'"
const sorted=x=>[...x].sort((a,b)=>a.name.localeCompare(b.name))
const configOK=x=>x===null||(Array.isArray(x)&&(x.length===0||(x.length===1&&x[0]==='search_path=pg_catalog, pg_temp')))
export function checkHookSnapshot(hooks){
 if(!Array.isArray(hooks)||hooks.length!==6)throw Error('EVENT_HOOK_SET_DRIFT')
 const actual=hooks.map(({sourceSha256,proconfig,triggerOwner,...x})=>x)
 if(JSON.stringify(sorted(actual))!==JSON.stringify(sorted(expectedHooks)))throw Error('EVENT_HOOK_METADATA_DRIFT')
 for(const h of hooks){
  if(h.triggerOwner!=='supabase_admin')throw Error('EVENT_HOOK_OWNER_DRIFT')
  if(sourceProof.functions[h.functionName]&&(h.sourceSha256!==sourceProof.functions[h.functionName].sha256||!configOK(h.proconfig)))throw Error('WATCHER_SOURCE_OR_CONFIG_UNAPPROVED')
 }
 return true
}
export function guardSQL(){
 const json=lit(JSON.stringify(sorted(expectedHooks)))+'::jsonb'
 return ` -- NEW_HOOK_PREFLIGHT: before any temporary GRANT or lock; no hook/config writes.
 IF (SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
  'name',e.evtname,'event',e.evtevent,'enabled',e.evtenabled::text,'tags',pg_catalog.to_jsonb(e.evttags),
  'functionOid',p.oid::bigint,'functionSchema',ns.nspname,'functionName',p.proname,
  'functionOwner',r.rolname,'language',l.lanname,'securityDefiner',p.prosecdef,'sourceMd5',pg_catalog.md5(p.prosrc)) ORDER BY e.evtname),'[]'::jsonb)
  FROM pg_catalog.pg_event_trigger e JOIN pg_catalog.pg_proc p ON p.oid=e.evtfoid
  JOIN pg_catalog.pg_namespace ns ON ns.oid=p.pronamespace JOIN pg_catalog.pg_roles r ON r.oid=p.proowner
  JOIN pg_catalog.pg_language l ON l.oid=p.prolang WHERE e.evtenabled<>'D') IS DISTINCT FROM ${json}
 OR EXISTS(SELECT FROM pg_catalog.pg_event_trigger e JOIN pg_catalog.pg_roles r ON r.oid=e.evtowner WHERE e.evtenabled<>'D' AND r.rolname<>'supabase_admin')
 THEN RAISE EXCEPTION 'EVENT_HOOK_SET_METADATA_OWNER_DRIFT'; END IF;
 ${Object.entries(sourceProof.functions).map(([name,v])=>`IF NOT EXISTS(SELECT FROM pg_catalog.pg_proc p WHERE p.oid=${v.oid} AND p.proname=${lit(name)}
  AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p.prosrc,'UTF8')),'hex')=${lit(v.sha256)}
  AND pg_catalog.octet_length(pg_catalog.convert_to(p.prosrc,'UTF8'))=${v.bytes}
  AND (p.proconfig IS NULL OR p.proconfig=ARRAY[]::text[] OR p.proconfig=ARRAY['search_path=pg_catalog, pg_temp']::text[]))
 THEN RAISE EXCEPTION 'WATCHER_SHA256_CONFIG_UNAPPROVED_${name}'; END IF;`).join('\n ')}
 -- END_NEW_HOOK_PREFLIGHT
`
}
const oldGuard=" IF EXISTS(SELECT FROM pg_catalog.pg_event_trigger WHERE evtenabled<>'D') THEN RAISE EXCEPTION 'EVENT_TRIGGER_SIDE_EFFECT_NOT_APPROVED'; END IF;\n"
const anchor=' IF NOT EXISTS(SELECT FROM pg_catalog.pg_roles WHERE oid=16388'
const receiptAnchor="SELECT pg_catalog.jsonb_build_object(\n 'batchId'"
const receiptMarker="'continuationId','FL-S3-HOOK-CONTINUATION-20261101',\n "
const one=(text,needle)=>{if(text.split(needle).length!==2)throw Error('EXACT_OVERLAY_ANCHOR_REQUIRED')}
export function renderCandidate(){
 const old=inheritedApply()
 if(sha(old)!=='5123e5024c7eeba9ed55cf0b8721a2b6aa19257be5ff143d5b2f2383251c81f2')throw Error('INHERITED_APPLY_CHANGED')
 one(old,oldGuard);one(old,anchor)
 one(old,receiptAnchor)
 const current=old.replace(oldGuard,'').replace(anchor,guardSQL()+anchor).replace(receiptAnchor,'SELECT pg_catalog.jsonb_build_object(\n '+receiptMarker+"'batchId'")
 // An inverse overlay proves all 115 typed rows and every other guard/statement unchanged.
 if(current.replace(guardSQL(),'').replace(receiptMarker,'').replace(' IF EXISTS(SELECT FROM pg_catalog.pg_trigger WHERE',oldGuard+' IF EXISTS(SELECT FROM pg_catalog.pg_trigger WHERE')!==old)throw Error('NON_GUARD_SQL_DELTA_REFUSED')
 return current
}
export const readback=()=>renderReadback().replace(receiptAnchor,'SELECT pg_catalog.jsonb_build_object(\n '+receiptMarker+"'batchId'")+'\n'

// Reuse the proven traversal/envelope/byte limits; adapt only the fixed receipt contract.
export function receiverSource(){
 const old=read('../readonly-hook-probe-20261101/receiver.mjs')
 if(sha(old)!=='3ba63ffc18618ba0e00074d18492d445966a8c5c01107c18fd2682a8301ecd7d')throw Error('INHERITED_RECEIVER_CHANGED')
 const safe=`function safeReceipt(raw) {
 if(!plain(raw)||own(raw,'continuationId')!=='FL-S3-HOOK-CONTINUATION-20261101'||own(raw,'batchId')!=='FL-S3-FINANCIAL-FIXTURE-20261101'||!['COMMITTED_FIXTURE_ONLY','OBSERVED_FIXED_ROWS_ONLY'].includes(own(raw,'status'))||own(raw,'database')!=='postgres'||own(raw,'sessionUser')!=='postgres'||own(raw,'sourceDataSha256')!=='46cdc0a3e742541fa4c365f706ff295e3bcca99a6e2f114843bfba8e4ddfd3b7'||own(raw,'realReceiptProduced')!==false)return null
 const c=own(raw,'counts'),counts={};if(!plain(c))return null
 for(const name of tableNames){const v=own(c,name);if(!int(v))return null;counts[name]=v}
 for(const name of ['allImagesMatch','temporaryCatalogGone'])if(typeof own(raw,name)!=='boolean')return null
 return {continuationId:'FL-S3-HOOK-CONTINUATION-20261101',batchId:own(raw,'batchId'),status:own(raw,'status'),database:'postgres',sessionUser:'postgres',sourceDataSha256:own(raw,'sourceDataSha256'),realReceiptProduced:false,counts,allImagesMatch:own(raw,'allImagesMatch'),temporaryCatalogGone:own(raw,'temporaryCatalogGone')}
}
`
 const classify=`export function classifyCapture(evidence) {
 if(evidence.topLevelError)return {status:'NATIVE_ERROR_FLAG_ONLY_NO_RAW_ERROR',receipt:null}
 const unique=[...new Map(evidence.validReceipts.map(r=>[canonical(r),r])).values()]
 if(evidence.limitsReached)return {status:'CAPTURE_LIMIT_STOP',receipt:null}
 if(unique.length>1)return {status:'CONFLICTING_FIXED_RECEIPTS_STOP',receipt:null}
 if(evidence.invalidReceiptCount)return {status:'INVALID_FIXED_RECEIPT_STOP',receipt:null}
 if(unique.length===0)return {status:'UNRECOGNIZED_OR_MISSING_RECEIPT_NOT_DATABASE_ERROR',receipt:null}
 const receipt=unique[0]
 const exact=tableNames.every((t,n)=>receipt.counts[t]===maxCounts[n])
 const zero=tableNames.every(t=>receipt.counts[t]===0)
 const status=exact&&receipt.allImagesMatch&&receipt.temporaryCatalogGone?'FIXED_115_IMAGES_AND_TEMPORARY_RESIDUE_CHECKED_NOT_RLS_OR_FLOW_PASS':receipt.status==='OBSERVED_FIXED_ROWS_ONLY'&&zero&&receipt.temporaryCatalogGone?'FIXED_IDS_ZERO_TEMPORARY_RESIDUE_ZERO_NOT_HISTORICAL_PROOF':'PARTIAL_OR_RESTORATION_ANOMALY_STOP'
 return {status,receipt,distinctReceipts:1,mirroredCopies:evidence.validReceipts.length}
}
`
 let s=old.replace(/function safeReceipt\(raw\) \{[\s\S]*?\n\}\nconst canonical=/,safe+'const canonical=')
 s=s.replace(/export function classifyCapture\(evidence\) \{[\s\S]*?\n\}\n\nexport async/,classify+'\nexport async').replaceAll('fl_s3_probe','fl_s3_result')
 // Capture overflow must not destructure the former hook receipt shape.
 s=s.replace(/evidence\.recognizedCores=evidence\.validReceipts\.map\(\(\{hooks,\.\.\.core\}\)=>[\s\S]*?\n/, 'evidence.recognizedCores=evidence.validReceipts.map(r=>r)\n')
 if(s===old||s.includes("own(raw,'kind')")||s.includes('hooks.total'))throw Error('RECEIPT_OVERLAY_FAILED')
 return s
}
