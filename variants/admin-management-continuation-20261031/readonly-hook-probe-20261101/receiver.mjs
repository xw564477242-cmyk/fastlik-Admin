// Pure bounded native-result capture. No filesystem, network, credentials, SQL execution or eval.
const tableNames=['WalletAccount','WalletOperation','Journal','JournalEntry','TreasuryPosition']
const maxCounts=[4,28,27,54,2]
const policies=['fl_s3_init_account_20261101','fl_s3_init_operation_20261101','fl_s3_init_journal_20261101','fl_s3_init_entry_20261101','fl_s3_init_position_20261101']
const containerKeys=['content','structuredContent','result','data','rows','response','nativeResult','output','value','toolResult']
const shapeKeys=new Set([...containerKeys,'type','text','isError','fl_s3_probe'])
const own=(v,k)=>{if(!v || typeof v!=='object')return undefined;const d=Object.getOwnPropertyDescriptor(v,k);return d && 'value' in d?d.value:undefined}
const plain=v=>!!v && typeof v==='object' && !Array.isArray(v) && [Object.prototype,null].includes(Object.getPrototypeOf(v))
const int=(v,max=1000000)=>typeof v==='number' && Number.isSafeInteger(v) && v>=0 && v<=max
const word=v=>typeof v==='string' && v.length>0 && v.length<=128 && /^[\p{L}\p{N}_.$:-]+$/u.test(v)
function safeReceipt(raw) {
 if(!plain(raw) || own(raw,'kind')!=='FL_S3_STATUS_HOOK_READONLY_V1' || own(raw,'expectedProjectId')!=='vjauheoyeysgezbxhbcc')return null
 const i=own(raw,'identity'),c=own(raw,'counts'),p=own(raw,'policies'),m=own(raw,'memberships'),h=own(raw,'hooks')
 if(![i,c,p,m,h].every(plain))return null
 const identity={}
 for(const key of ['database','sessionUser','currentUser']){const v=own(i,key);if(!word(v))return null;identity[key]=v}
 for(const key of ['sessionOid','currentOid']){const v=own(i,key);if(!int(v,4294967295))return null;identity[key]=v}
 const version=own(i,'serverVersion');if(typeof version!=='string'||version.length>80||!/^[0-9A-Za-z .()+_-]+$/.test(version))return null;identity.serverVersion=version
 for(const key of ['super','bypassRls','createRole']){const v=own(i,key);if(typeof v!=='boolean')return null;identity[key]=v}
 const counts={},policyCounts={},memberships={}
 for(const name of tableNames){const r=own(c,name);if(!plain(r))return null;const row={seen:own(r,'seen'),inScope:own(r,'inScope'),outOfScope:own(r,'outOfScope')};if(!Object.values(row).every(v=>int(v))||row.inScope+row.outOfScope!==row.seen)return null;counts[name]=row}
 for(const name of policies){const v=own(p,name);if(!int(v))return null;policyCounts[name]=v}
 for(const name of ['b6_business_owner','b7_business_owner_20261016']){const r=own(m,name);if(!plain(r)||!int(own(r,'temporaryGrantorPostgres'))||typeof own(r,'originalAdminEdgeMatches')!=='boolean')return null;memberships[name]={temporaryGrantorPostgres:own(r,'temporaryGrantorPostgres'),originalAdminEdgeMatches:own(r,'originalAdminEdgeMatches')}}
 const total=own(h,'total'),limit=own(h,'limit'),truncated=own(h,'truncated'),items=own(h,'items')
 if(!int(total)||limit!==16||typeof truncated!=='boolean'||!Array.isArray(items)||items.length>16||items.length!==Math.min(total,16)||truncated!==(total>16))return null
 const hooks=[]
 for(const row of items){
  if(!plain(row))return null
  const hook={}
  for(const key of ['name','event','functionSchema','functionName','functionOwner','language']){const v=own(row,key);if(!word(v))return null;hook[key]=v}
  const enabled=own(row,'enabled');if(!['O','R','A'].includes(enabled))return null;hook.enabled=enabled
  const oid=own(row,'functionOid');if(!int(oid,4294967295))return null;hook.functionOid=oid
  const definer=own(row,'securityDefiner');if(typeof definer!=='boolean')return null;hook.securityDefiner=definer
  const md5=own(row,'sourceMd5');if(typeof md5!=='string'||!/^[a-f0-9]{32}$/.test(md5))return null;hook.sourceMd5=md5
  const tags=own(row,'tags'),tagsTotal=own(row,'tagsTotal'),tagsTruncated=own(row,'tagsTruncated')
  if(tags===null){if(tagsTotal!==null||tagsTruncated!==false)return null;hook.tags=null;hook.tagsTotal=null;hook.tagsTruncated=false}
  else {if(!Array.isArray(tags)||tags.length>32||!tags.every(t=>typeof t==='string'&&/^[A-Z ]{1,80}$/.test(t))||!int(tagsTotal)||tags.length!==Math.min(tagsTotal,32)||tagsTruncated!==(tagsTotal>32))return null;hook.tags=tags.slice();hook.tagsTotal=tagsTotal;hook.tagsTruncated=tagsTruncated}
  hooks.push(hook)
 }
 return {kind:'FL_S3_STATUS_HOOK_READONLY_V1',expectedProjectId:'vjauheoyeysgezbxhbcc',identity,counts,policies:policyCounts,memberships,hooks:{total,limit:16,truncated,items:hooks}}
}
const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':plain(v)?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v)
const utf8Length=text=>{let n=0;for(const c of text){const v=c.codePointAt(0);n+=v<=127?1:v<=2047?2:v<=65535?3:4}return n}

export function captureNative(raw) {
 const evidence={phase:'BOUNDED_CAPTURE_BEFORE_CLASSIFICATION',topLevelError:own(raw,'isError')===true,structure:[],validReceipts:[],invalidReceiptCount:0,tagPayloadsParsed:0,tagOpenings:0,tagClosings:0,limitsReached:false,rawStored:false}
 let budget=0
 const seen=new WeakSet()
 const walk=(v,path,depth)=>{
  if(++budget>300||depth>12){evidence.limitsReached=true;return}
  if(Array.isArray(v)){
   evidence.structure.push({path,kind:'array',length:v.length})
   if(seen.has(v))return;seen.add(v)
   if(v.length>32)evidence.limitsReached=true
   for(let n=0;n<Math.min(v.length,32);n++)walk(own(v,String(n)),`${path}[${n}]`,depth+1)
  }else if(plain(v)){
   if(seen.has(v)){evidence.structure.push({path,kind:'shared-reference'});return}seen.add(v)
   const d=Object.getOwnPropertyDescriptors(v),keys=Object.keys(d)
   evidence.structure.push({path,kind:'object',recognizedKeys:keys.filter(k=>shapeKeys.has(k)),unknownKeyCount:keys.filter(k=>!shapeKeys.has(k)).length,accessorCount:keys.filter(k=>!('value' in d[k])).length})
   if('fl_s3_probe' in d){let value=own(v,'fl_s3_probe');if(typeof value==='string'&&value.length<=65536)try{value=JSON.parse(value)}catch{}const receipt=safeReceipt(value);if(receipt){if(evidence.validReceipts.length<4)evidence.validReceipts.push(receipt);else evidence.limitsReached=true}else evidence.invalidReceiptCount++}
   for(const key of containerKeys)if(key in d)walk(own(v,key),`${path}.${key}`,depth+1)
   if(own(v,'type')==='text' && 'text' in d)walk(own(v,'text'),`${path}.text`,depth+1)
  }else if(typeof v==='string'){
   evidence.structure.push({path,kind:'text',characters:v.length})
   if(v.length>65536){evidence.limitsReached=true;return}
   try{const decoded=JSON.parse(v);if(decoded&&typeof decoded==='object'){walk(decoded,`${path}:json`,depth+1);return}}catch{}
   // Existing official envelopes mention the opening tag in prose before the actual JSON block.
   // Pair each closing tag with its nearest same-ID opening, never the first prose mention.
   const stack=[]
   for(const match of v.matchAll(/<(\/?)untrusted-data-([a-zA-Z0-9-]+)>/g)){
    if(!match[1]){evidence.tagOpenings++;stack.push({id:match[2],end:match.index+match[0].length})}
    else {
     evidence.tagClosings++;const n=stack.findLastIndex(x=>x.id===match[2]);if(n<0)continue
     const opening=stack[n];stack.splice(n)
     try{const decoded=JSON.parse(v.slice(opening.end,match.index).trim());if(decoded&&typeof decoded==='object'){evidence.tagPayloadsParsed++;walk(decoded,`${path}:tagged-json`,depth+1)}}catch{}
    }
   }
  }else evidence.structure.push({path,kind:v===null?'null':typeof v})
 }
 walk(raw,'$',0)
 // Keep the safe persistence payload under a fixed byte limit, including mirrored containers.
 if(utf8Length(JSON.stringify(evidence))>60000){
  evidence.limitsReached=true
  evidence.omittedRecognizedReceiptCount=evidence.validReceipts.length
  evidence.recognizedCores=evidence.validReceipts.map(({hooks,...core})=>({...core,hooks:{total:hooks.total,limit:hooks.limit,truncated:hooks.truncated,detailsOmittedByCaptureByteLimit:true}}))
  evidence.validReceipts=[]
  evidence.omittedStructureNodes=Math.max(0,evidence.structure.length-64)
  evidence.structure=evidence.structure.slice(0,64)
 }
 return evidence
}

export function classifyCapture(evidence) {
 if(evidence.topLevelError)return {status:'NATIVE_ERROR_FLAG_ONLY_NO_RAW_ERROR',receipt:null}
 const unique=[...new Map(evidence.validReceipts.map(r=>[canonical(r),r])).values()]
 if(evidence.limitsReached)return {status:'CAPTURE_LIMIT_STOP',receipt:null}
 if(unique.length>1)return {status:'CONFLICTING_FIXED_RECEIPTS_STOP',receipt:null}
 if(evidence.invalidReceiptCount)return {status:'INVALID_FIXED_RECEIPT_STOP',receipt:null}
 if(unique.length===0)return {status:'UNRECOGNIZED_OR_MISSING_RECEIPT_NOT_DATABASE_ERROR',receipt:null}
 const receipt=unique[0],i=receipt.identity
 if(i.database!=='postgres'||i.sessionUser!=='postgres'||i.currentUser!=='postgres'||i.sessionOid!==16388||i.currentOid!==16388||i.super||!i.bypassRls||!i.createRole)return {status:'FIXED_RECEIPT_IDENTITY_MISMATCH_STOP',receipt}
 if(tableNames.some((t,n)=>receipt.counts[t].seen>maxCounts[n]||receipt.counts[t].outOfScope>0))return {status:'FIXED_RECEIPT_SCOPE_OR_COUNT_ANOMALY_STOP',receipt}
 return {status:'FIXED_READONLY_RECEIPT_CAPTURED_NOT_FLOW_OR_RLS_PASS',receipt,mirroredCopies:evidence.validReceipts.length,distinctReceipts:1}
}

export async function captureThenClassify(raw,persistBoundedEvidence) {
 const evidence=captureNative(raw)
 await persistBoundedEvidence(evidence) // Must succeed before classification is exposed.
 return classifyCapture(evidence)
}
