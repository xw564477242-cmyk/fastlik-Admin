// Pure diagnostic receipt parser. Only the fixed catalog projection is retained.
export function createDiagnosticBase(contract){
 const own=(v,k)=>{if(!v||typeof v!=='object')return undefined;const d=Object.getOwnPropertyDescriptor(v,k);return d&&'value' in d?d.value:undefined}
 const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
 const word=v=>typeof v==='string'&&v.length>0&&v.length<=128&&/^[\p{L}\p{N}_.$:-]+$/u.test(v)
 const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000
 const type=v=>v===undefined?'MISSING':v===null?'null':Array.isArray(v)?'array':typeof v
 const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':obj(v)?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v)
 const eq=(a,b)=>canonical(a)===canonical(b)
 const keys=(v,want)=>obj(v)&&Object.keys(v).sort().join(',')===[...want].sort().join(',')
 const validValue=(k,v)=>k==='tags'?v===null||Array.isArray(v)&&v.length<=32&&v.every(t=>typeof t==='string'&&/^[A-Z ]{1,80}$/.test(t)):k==='functionOid'?Number.isSafeInteger(v)&&v>0&&v<=4294967295||typeof v==='string'&&/^[1-9][0-9]{0,9}$/.test(v)&&Number(v)<=4294967295:k==='securityDefiner'?typeof v==='boolean':k==='sourceMd5'?typeof v==='string'&&/^[a-f0-9]{32}$/.test(v):word(v)
 const validObject=v=>keys(v,contract.fields)&&contract.fields.every(k=>validValue(k,own(v,k)))
 function safe(raw){
  if(!obj(raw)||raw.kind!=='FL_HOOK_GUARD_COMPARE_V1'||raw.status!=='OBSERVED_FIXED_ROWS_ONLY'||raw.expectedProjectId!=='vjauheoyeysgezbxhbcc'||!['database','sessionUser','currentUser'].every(k=>word(own(raw,k)))||typeof raw.serverVersion!=='string'||raw.serverVersion.length>80||!/^[0-9A-Za-z .()+_-]+$/.test(raw.serverVersion))return null
  if(raw.expectedCount!==contract.rows.length||![raw.actualCount,raw.totalItems,raw.sessionOid,raw.currentOid].every(integer)||raw.truncated!==(raw.totalItems>16)||!Array.isArray(raw.items)||raw.items.length!==Math.min(raw.totalItems,16))return null
  if(![raw.missingHooks,raw.extraHooks].every(a=>Array.isArray(a)&&a.length<=16&&a.every(word)&&new Set(a).size===a.length))return null
  const items=[]
  for(const item of raw.items){
   if(!keys(item,['name','presence','actualRaw','actualNormalized','expected','rawMatches','normalizedMatches','eventOwner','fields'])||!word(item.name)||!['EXPECTED_ONLY','ACTUAL_ONLY','BOTH'].includes(item.presence))return null
   const expect=contract.rows.find(r=>r.name===item.name)??null,a=item.actualRaw,n=item.actualNormalized
   if(!eq(item.expected,expect)||a!==null&&!validObject(a)||n!==null&&!validObject(n)||a!==null&&a.name!==item.name)return null
   if(item.presence!==(a===null?'EXPECTED_ONLY':expect===null?'ACTUAL_ONLY':'BOTH'))return null
   if(!eq(n,a===null?null:{...a,functionOid:Number(a.functionOid)}))return null
   const rawMatches=a!==null&&expect!==null&&eq(a,expect),normalizedMatches=n!==null&&expect!==null&&eq(n,expect)
   if(item.rawMatches!==rawMatches||item.normalizedMatches!==normalizedMatches)return null
   const owner=item.eventOwner
   if(!keys(owner,['actual','expected','actualType','expectedType','matches'])||owner.actual!==null&&!word(owner.actual)||owner.expected!==contract.eventOwner||owner.expectedType!=='string'||owner.actualType!==(owner.actual===null?'MISSING':'string')||owner.matches!==(owner.actual===contract.eventOwner))return null
   if(a!==null&&owner.actual===null||a===null&&owner.actual!==null||!Array.isArray(item.fields)||item.fields.length!==contract.fields.length)return null
   const fields=[]
   for(const f of item.fields){
    if(!keys(f,['field','actual','normalized','expected','actualType','normalizedType','expectedType','equalRaw','equalNormalized'])||!contract.fields.includes(f.field))return null
    const av=a?.[f.field],nv=n?.[f.field],ev=expect?.[f.field]
    if(!eq(f.actual,av??null)||!eq(f.normalized,nv??null)||!eq(f.expected,ev??null)||f.actualType!==type(av)||f.normalizedType!==type(nv)||f.expectedType!==type(ev)||f.equalRaw!==eq(av,ev)||f.equalNormalized!==eq(nv,ev))return null
    fields.push({field:f.field,actual:f.actual,normalized:f.normalized,expected:f.expected,actualType:f.actualType,normalizedType:f.normalizedType,expectedType:f.expectedType,equalRaw:f.equalRaw,equalNormalized:f.equalNormalized})
   }
   if(new Set(fields.map(f=>f.field)).size!==contract.fields.length)return null
   items.push({name:item.name,presence:item.presence,actualRaw:a,actualNormalized:n,expected:expect,rawMatches,normalizedMatches,eventOwner:{actual:owner.actual,expected:contract.eventOwner,actualType:owner.actualType,expectedType:'string',matches:owner.matches},fields})
  }
  if(new Set(items.map(i=>i.name)).size!==items.length)return null
  return {kind:raw.kind,status:raw.status,expectedProjectId:raw.expectedProjectId,database:raw.database,sessionUser:raw.sessionUser,currentUser:raw.currentUser,sessionOid:raw.sessionOid,currentOid:raw.currentOid,serverVersion:raw.serverVersion,expectedCount:raw.expectedCount,actualCount:raw.actualCount,totalItems:raw.totalItems,truncated:raw.truncated,missingHooks:raw.missingHooks.slice(),extraHooks:raw.extraHooks.slice(),items}
 }
 function captureNative(raw){
  const e={phase:'BOUNDED_CAPTURE_BEFORE_CLASSIFICATION',topLevelError:own(raw,'isError')===true,structure:[],validReceipts:[],invalidReceiptCount:0,limitsReached:false,rawStored:false}
  const seen=new WeakSet(),containers=['content','structuredContent','result','data','rows','output','value'];let visited=0
  const walk=(v,depth=0)=>{
   if(++visited>100||depth>12){e.limitsReached=true;return}
   if(Array.isArray(v)){if(v.length>16)e.limitsReached=true;for(let n=0;n<Math.min(v.length,16);n++)walk(own(v,String(n)),depth+1);return}
   if(obj(v)){
    if(seen.has(v))return;seen.add(v)
    if(own(v,'fl_hook_compare')!==undefined){const parsed=safe(own(v,'fl_hook_compare'));if(parsed){if(e.validReceipts.length<2)e.validReceipts.push(parsed);else e.limitsReached=true}else e.invalidReceiptCount++}
    for(const k of containers)if(own(v,k)!==undefined)walk(own(v,k),depth+1)
    if(own(v,'type')==='text')walk(own(v,'text'),depth+1)
   }else if(typeof v==='string'){
    e.structure.push({kind:'text',characters:v.length})
    if(v.length>200000){e.limitsReached=true;return}
    let parsed=false
    try{const x=JSON.parse(v);if(x&&typeof x==='object'){parsed=true;walk(x,depth+1)}}catch{parsed=false}
    if(parsed)return
    const openings=[]
    for(const m of v.matchAll(/<(\/?)untrusted-data-([a-zA-Z0-9-]+)>/g)){
     if(!m[1])openings.push({id:m[2],end:m.index+m[0].length})
     else{const n=openings.findLastIndex(x=>x.id===m[2]);if(n<0)continue;const start=openings[n].end;openings.splice(n);try{walk(JSON.parse(v.slice(start,m.index).trim()),depth+1)}catch{e.invalidReceiptCount++}}
    }
   }
  }
  try{walk(raw)}catch{e.limitsReached=true}
  return e
 }
 function classifyCapture(e){
  if(e.topLevelError||e.limitsReached||e.invalidReceiptCount)return {status:'DIAGNOSTIC_ERROR_OR_INCOMPLETE_STOP',receipt:null}
  const unique=[...new Map(e.validReceipts.map(r=>[canonical(r),r])).values()]
  if(unique.length!==1)return {status:'DIAGNOSTIC_MISSING_OR_CONFLICTING_STOP',receipt:null}
  const r=unique[0]
  if(r.database!=='postgres'||r.sessionUser!==contract.actor.name||r.currentUser!==contract.actor.name||r.sessionOid!==contract.actor.oid||r.currentOid!==contract.actor.oid||!r.serverVersion.startsWith(contract.serverMajor+'.')||r.truncated||r.items.length!==r.totalItems)return {status:'DIAGNOSTIC_IDENTITY_OR_TRUNCATION_STOP',receipt:r,patchAllowed:false}
  const missing=r.items.filter(i=>i.presence==='EXPECTED_ONLY').map(i=>i.name).sort(),extra=r.items.filter(i=>i.presence==='ACTUAL_ONLY').map(i=>i.name).sort()
  if(!eq(missing,[...r.missingHooks].sort())||!eq(extra,[...r.extraHooks].sort()))return {status:'DIAGNOSTIC_PRESENCE_SUMMARY_MISMATCH_STOP',receipt:r,patchAllowed:false}
  const ownerDrift=r.items.some(i=>!i.eventOwner.matches),nonOid=r.items.flatMap(i=>i.fields.filter(f=>!f.equalRaw&&f.field!=='functionOid').map(f=>({hook:i.name,field:f.field})))
  const setSame=r.expectedCount===6&&r.actualCount===6&&r.totalItems===6&&missing.length===0&&extra.length===0
  if(!setSame||ownerDrift||nonOid.length||!r.items.every(i=>i.normalizedMatches))return {status:'REAL_METADATA_OR_OWNER_DRIFT_STOP',receipt:r,patchAllowed:false,ownerDrift,nonOidDifferences:nonOid}
  const diffs=r.items.flatMap(i=>i.fields.filter(f=>!f.equalRaw))
  const onlyOid=diffs.length===6&&r.items.every(i=>i.fields.some(f=>!f.equalRaw&&f.field==='functionOid'&&f.actualType==='string'&&f.expectedType==='number'&&f.normalizedType==='number'&&f.equalNormalized))
  return {status:onlyOid?'ONLY_OID_JSON_REPRESENTATION_DIFFERENCE':diffs.length?'OID_PATTERN_NOT_COMPLETE_STOP':'NO_GUARD_DIFFERENCE_NO_PATCH',receipt:r,patchAllowed:onlyOid,ownerDrift:false,nonOidDifferences:[]}
 }
 return {captureNative,classifyCapture}
}
