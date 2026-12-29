// Generates local review artifacts only; it does NOT invoke future native entrypoints.
import fs from 'node:fs'
import {renderCandidate,readback,receiverSource,guardSQL,sourceProof,expectedHooks,sha} from './candidate.mjs'
const put=(n,s)=>fs.writeFileSync(new URL(n,import.meta.url),s,{mode:0o600,flag:'wx'})
const json=x=>JSON.stringify(x,null,2)+'\n'
put('APPLY.sql',renderCandidate())
put('READBACK.sql',readback())
put('guard.sql',guardSQL())
put('receiver.mjs',receiverSource())
put('SOURCE-PROOF.json',json(sourceProof))
put('HOOK-SNAPSHOT.json',json({observed:expectedHooks,liveSha256AndConfig:'NOT_VERIFIED',triggerOwnerSupabaseAdmin:'FUTURE_CONSERVATIVE_PRECONDITION_NOT_OBSERVED'}))
const root=new URL('.',import.meta.url).pathname.replace(/\/$/,'')
for(const phase of ['APPLY','READBACK'])put(phase.toLowerCase()+'.exec.js',`// Future functions.exec payload. NEW owner complete-package AND native approval required.
const root=${JSON.stringify(root)},phase=${JSON.stringify(phase)};
const quote=s=>"'"+s.replaceAll("'","'\\\\''")+"'";
const local=async(command,arg='')=>{
 const r=await tools.exec_command({cmd:\`/opt/homebrew/bin/node local.mjs \${command} \${phase}\${arg?' '+arg:''}\`,workdir:root,max_output_tokens:10000});
 if(r.exit_code!==0||r.session_id)throw Error('LOCAL_CAPTURE_STOP_NO_RETRY');return JSON.parse(r.output);
};
const meta=await local('prepare');
if(meta.projectId!=='vjauheoyeysgezbxhbcc'||meta.phase!==phase||!Number.isInteger(meta.chunks)||meta.chunks<1||meta.chunks>40)throw Error('FIXED_TARGET_OR_BOUNDS_REFUSED');
const parts=[];for(let n=0;n<meta.chunks;n++){const p=await local('chunk',String(n));if(p.index!==n)throw Error('CHUNK_ORDER_REFUSED');parts.push(p.part)}
const textPayload=parts.join('');if(textPayload.length!==meta.length)throw Error('PAYLOAD_INCOMPLETE');
const payload=JSON.parse(textPayload);if(payload.projectId!==meta.projectId||payload.phase!==phase)throw Error('TARGET_OR_PHASE_REFUSED');
// Evaluate only manifest-bound local receiver source, NEVER result text.
const api=new Function(payload.receiver.replace(/^export /gm,'')+';return {captureNative};')();
const marked=await local('mark-sent');if(marked.status!=='ONE_NEW_NATIVE_INTENT'||marked.phase!==phase)throw Error('DISPATCH_REFUSED');
let raw;try{raw=await tools.mcp__codex_apps__supabase_execute_sql({project_id:payload.projectId,query:payload.query})}catch{raw={isError:true}}
const evidence=api.captureNative(raw);
const saved=await local('persist',quote(JSON.stringify(evidence)));if(saved.status!=='BOUNDED_CAPTURE_PERSISTED')throw Error('CAPTURE_NOT_PERSISTED_STOP');
text(await local('classify'));
// No retry, automatic second call, old APPLY/READBACK, hook changes or lifecycle actions.
`)
put('INHERITED-SOURCES.json',json(Object.fromEntries([
 '../dev-merged-candidate-20261101/APPLY.sql','../dev-merged-candidate-20261101/READBACK.sql','../dev-merged-candidate-20261101/sql-render.mjs','../dev-merged-candidate-20261101/plan.mjs','../dev-merged-candidate-20261101/PLAN.json','../dev-merged-candidate-20261101/inputs.json',
 '../offline-data-20261101/data.json','../offline-data-20261101/validate.mjs','../readonly-hook-probe-20261101/receiver.mjs','../readonly-hook-probe-20261101/CLASSIFICATION.json','../readonly-hook-probe-20261101/EXECUTION-RECEIPT.json'
].map(p=>[p,sha(fs.readFileSync(new URL(p,import.meta.url)))]))))
