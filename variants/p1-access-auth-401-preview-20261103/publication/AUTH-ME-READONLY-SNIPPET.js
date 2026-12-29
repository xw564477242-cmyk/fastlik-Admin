(async () => {
 const marker='P1_AUTH_READONLY_20261103';
 const expectedOrigin='https://endpoint-782090ea.example.invalid';
 if(location.origin!==expectedOrigin){console.log(marker+' '+JSON.stringify({result:'WRONG_ORIGIN_STOP'}));return;}
 const safeUrl=value=>{try{const u=new URL(value);return u.origin+u.pathname;}catch{return null;}};
 const out={page:safeUrl(location.href),loadedScripts:Array.from(document.scripts).filter(s=>s.src).map(s=>safeUrl(s.src))};
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 try{
  out.clientTrace=crypto.randomUUID();
  const r=await fetch('/api/admin/auth/me',{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'manual',signal:controller.signal,headers:{Accept:'application/json','X-Trace-Id':out.clientTrace,'X-Requested-With':'XMLHttpRequest','CF-Access-Authenticate-Method':'ajax'}});
  out.status=r.status;out.responseType=r.type;out.redirected=r.redirected;out.finalUrl=safeUrl(r.url);
  const trace=r.headers.get('x-trace-id'),commit=r.headers.get('x-fastlink-source-commit'),snapshot=r.headers.get('x-fastlink-source-snapshot');
  out.responseTrace=trace&&uuid.test(trace)?trace:null;
  out.sourceCommit=commit&&/^[a-f0-9]{40}$/.test(commit)?commit:null;
  out.sourceSnapshot=snapshot&&/^[a-f0-9]{64}$/.test(snapshot)?snapshot:null;
  out.bodyStatus='NOT_READ';
  if(r.status===401&&/^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;|$)/i.test(r.headers.get('content-type')||'')){
   try{
    const declared=Number(r.headers.get('content-length'));
    if(Number.isFinite(declared)&&declared>8192)throw Error('LIMIT');
    if(!r.body)throw Error('NO_STREAM');
    const reader=r.body.getReader(),parts=[];let total=0;
    try{for(;;){const part=await reader.read();if(part.done)break;total+=part.value.byteLength;if(total>8192){await reader.cancel();throw Error('LIMIT');}parts.push(part.value);}}finally{reader.releaseLock();}
    const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
    const payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    out.bodyStatusCode=payload&&typeof payload==='object'&&!Array.isArray(payload)&&typeof payload.statusCode==='number'?payload.statusCode:null;
    out.bodyStatus='ONLY_STATUS_CODE_EXTRACTED';
   }catch{out.bodyStatus='INVALID_OR_OVER_LIMIT_UNKNOWN';}
  }
 }catch{out.result='NETWORK_OR_ABORT_UNKNOWN';}
 finally{clearTimeout(timer);}
 console.log(marker+' '+JSON.stringify(out));
})()