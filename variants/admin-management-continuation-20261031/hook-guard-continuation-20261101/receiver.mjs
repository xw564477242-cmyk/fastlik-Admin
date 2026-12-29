// Pure bounded native-result capture. No filesystem, network, credentials, SQL execution or eval.
const tableNames=['WalletAccount','WalletOperation','Journal','JournalEntry','TreasuryPosition']
const maxCounts=[4,28,27,54,2]
const policies=['fl_s3_init_account_20261101','fl_s3_init_operation_20261101','fl_s3_init_journal_20261101','fl_s3_init_entry_20261101','fl_s3_init_position_20261101']
const containerKeys=['content','structuredContent','result','data','rows','response','nativeResult','output','value','toolResult']
const shapeKeys=new Set([...containerKeys,'type','text','isError','fl_s3_result'])
const own=(v,k)=>{if(!v || typeof v!=='object')return undefined;const d=Object.getOwnPropertyDescriptor(v,k);return d && 'value' in d?d.value:undefined}
const plain=v=>!!v && typeof v==='object' && !Array.isArray(v) && [Object.prototype,null].includes(Object.getPrototypeOf(v))
const int=(v,max=1000000)=>typeof v==='number' && Number.isSafeInteger(v) && v>=0 && v<=max
const word=v=>typeof v==='string' && v.length>0 && v.length<=128 && /^[\p{L}\p{N}_.$:-]+$/u.test(v)
function safeReceipt(raw) {
 if(!plain(raw)||own(raw,'continuationId')!=='FL-S3-HOOK-CONTINUATION-20261101'||own(raw,'batchId')!=='FL-S3-FINANCIAL-FIXTURE-20261101'||!['COMMITTED_FIXTURE_ONLY','OBSERVED_FIXED_ROWS_ONLY'].includes(own(raw,'status'))||own(raw,'database')!=='postgres'||own(raw,'sessionUser')!=='postgres'||own(raw,'sourceDataSha256')!=='46cdc0a3e742541fa4c365f706ff295e3bcca99a6e2f114843bfba8e4ddfd3b7'||own(raw,'realReceiptProduced')!==false)return null
 const c=own(raw,'counts'),counts={};if(!plain(c))return null
 for(const name of tableNames){const v=own(c,name);if(!int(v))return null;counts[name]=v}
 for(const name of ['allImagesMatch','temporaryCatalogGone'])if(typeof own(raw,name)!=='boolean')return null
 return {continuationId:'FL-S3-HOOK-CONTINUATION-20261101',batchId:own(raw,'batchId'),status:own(raw,'status'),database:'postgres',sessionUser:'postgres',sourceDataSha256:own(raw,'sourceDataSha256'),realReceiptProduced:false,counts,allImagesMatch:own(raw,'allImagesMatch'),temporaryCatalogGone:own(raw,'temporaryCatalogGone')}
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
   if('fl_s3_result' in d){let value=own(v,'fl_s3_result');if(typeof value==='string'&&value.length<=65536)try{value=JSON.parse(value)}catch{}const receipt=safeReceipt(value);if(receipt){if(evidence.validReceipts.length<4)evidence.validReceipts.push(receipt);else evidence.limitsReached=true}else evidence.invalidReceiptCount++}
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
  evidence.recognizedCores=evidence.validReceipts.map(r=>r)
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
 const receipt=unique[0]
 const exact=tableNames.every((t,n)=>receipt.counts[t]===maxCounts[n])
 const zero=tableNames.every(t=>receipt.counts[t]===0)
 const status=exact&&receipt.allImagesMatch&&receipt.temporaryCatalogGone?'FIXED_115_IMAGES_AND_TEMPORARY_RESIDUE_CHECKED_NOT_RLS_OR_FLOW_PASS':receipt.status==='OBSERVED_FIXED_ROWS_ONLY'&&zero&&receipt.temporaryCatalogGone?'FIXED_IDS_ZERO_TEMPORARY_RESIDUE_ZERO_NOT_HISTORICAL_PROOF':'PARTIAL_OR_RESTORATION_ANOMALY_STOP'
 return {status,receipt,distinctReceipts:1,mirroredCopies:evidence.validReceipts.length}
}

export async function captureThenClassify(raw,persistBoundedEvidence) {
 const evidence=captureNative(raw)
 await persistBoundedEvidence(evidence) // Must succeed before classification is exposed.
 return classifyCapture(evidence)
}
