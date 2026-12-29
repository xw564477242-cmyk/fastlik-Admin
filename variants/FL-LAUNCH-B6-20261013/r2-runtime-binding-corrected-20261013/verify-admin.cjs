'use strict';
// STATIC CANDIDATE ONLY. Original I01-I07; no listener, providers or new test groups.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
if(process.version!=='v22.22.1'||process.arch!=='arm64'||process.platform!=='linux')throw Error('NODE_PLATFORM');
if(require('@prisma/client/package.json').version!=='6.19.3')throw Error('PRISMA_VERSION');
const m=JSON.parse(fs.readFileSync('/task/runtime-private/runtime.json','utf8'));
const deadline=Date.parse(m.expiresAt);
if(!Number.isFinite(deadline)||Date.now()>=deadline)throw Error('MATERIAL_EXPIRED');
process.env.PRISMA_QUERY_ENGINE_LIBRARY='/task/bundle/engine/libquery_engine.so.node';
const url=new URL('postgresql://127.0.0.1:5432/b6_r2');
url.username='b6_runtime';url.password=m.password;
url.searchParams.set('connection_limit','3');url.searchParams.set('pool_timeout','10');
process.env.DATABASE_URL=url.toString(); // Memory only; not argv/Docker env/output.
require('reflect-metadata');
const {Prisma}=require('@prisma/client');
const {of,lastValueFrom}=require('rxjs');
const {PrismaService}=require('./compiled/prisma/prisma.service');
const {SupportCaseService}=require('./compiled/support-cases/support-case.service');
const {AdminBearerGuard}=require('./compiled/admin-auth/admin-bearer.guard');
const {AdminAuthService}=require('./compiled/admin-auth/admin-auth.service');
const {withSupportTransaction}=require('./compiled/support-cases/support-transaction');
const {AuditInterceptor}=require('./compiled/common/interceptors/audit.interceptor');
const {AuditExceptionFilter}=require('./compiled/common/filters/audit-exception.filter');
const gateway=require('./compiled/support-cases/database-identity');
const result={scope:'LOCAL_REAL_PG_COMPILED_R1_HANDLERS_AND_ADAPTERS_ONLY',groups:{},status:'STOP',
 endUser:'BLOCKED',actualPooler:'DIRECT_PRISMA_POOL_NOT_DEPLOYED_POOLER',observations:[],sqlStates:{},
 limits:['No HTTP listener/deployed environment','END_USER HMAC and card Trace proof remain BLOCKED'],
 secretValuesIncluded:false};
function sqlState(e){
 const s=e?.code==='P2010'?e.meta?.code:e?.code;
 return typeof s==='string'&&/^[0-9A-Z]{5}$/.test(s)&&!/^P[0-9]{4}$/.test(s)?s:null;
}
class CrossScopeSuccess extends Error{constructor(){super('P0_CROSS_SCOPE_SUCCESS');}}
async function pgDenied(label,work,expected=['42501']){
 let error;
 try{await work();}catch(e){error=e;}
 if(!error)throw new CrossScopeSuccess();
 const state=sqlState(error);
 assert.ok(state&&expected.includes(state),'SERVER_SQLSTATE_NOT_CONFIRMED');
 result.sqlStates[label]=state;return error;
}
const client=new PrismaService(),pending=new Set();
let injectAuditFailure=false,transactions=0,businessWrites=0,auditAttempts=0,faultState=null,lastServerError;
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sql=(strings,...values)=>Prisma.sql(strings,...values);
const root=new Proxy(client,{get(target,key){
 if(key!=='$transaction'){const v=target[key];return typeof v==='function'?v.bind(target):v;}
 return (work,options)=>{
  transactions++;
  const p=target.$transaction(tx=>work(injectAuditFailure?new Proxy(tx,{get(t,k){
   if(k==='$executeRaw')return async tagged=>{
    const count=await t.$executeRaw(tagged);
    if(tagged.strings.join('?').includes('INSERT INTO public."SupportCase"'))businessWrites+=Number(count);
    return count;
   };
   if(k!=='auditLog')return Reflect.get(t,k);
   return {create:async a=>{
    auditAttempts++;const d=a.data;
    // R1's existing audit failure seam. Actual same-tx server INSERT with NULL
    // required requestId; bypasses Prisma delegate validation, not RLS/ACL.
    try{
     await t.$executeRaw(sql([
      'INSERT INTO public."AuditLog"(id,"tenantId","actorType","actorId",action,resource,"resourceId",metadata,"requestId") VALUES(',
      ',',',',',',',',',',',',',','::jsonb,NULL)'],
      crypto.randomUUID(),d.tenantId,d.actorType,d.actorId,d.action,d.resource,d.resourceId,JSON.stringify(d.metadata)));
    }catch(e){faultState=sqlState(e);throw e;}
    throw new Error('AUDIT_DATABASE_FAILURE_NOT_OBSERVED');
   }};
  }}):tx),options);
  pending.add(p);p.then(()=>pending.delete(p),()=>pending.delete(p));return p;
 };
}});
const auth={hash:AdminAuthService.prototype.hash};
const service=new SupportCaseService(root,auth),guard=new AdminBearerGuard(root,auth);
function req(key='A',tenantId=key==='B'?'tenant_B':'tenant_A',environment=key==='B'?'SANDBOX':'TEST',method='GET'){
 return {method,url:'/api/admin/tenants/'+tenantId+'/support-cases',params:{tenantId},query:{},body:{},
  headers:{authorization:'Bearer '+m.tokens[key]},requestId:'trace_0001'};
}
async function authenticated(key='A',tenant,environment,method='GET'){
 const r=req(key,tenant,environment,method);if(environment!==undefined)r.query.environment=environment;
 await guard.canActivate({switchToHttp:()=>({getRequest:()=>r})});return r;
}
const deny=(work,status)=>assert.rejects(work,e=>typeof e.getStatus==='function'&&e.getStatus()===status);
async function group(id,work,status='PASS_LOCAL_RUNTIME'){
 if(Date.now()>=deadline)throw Error('DEADLINE');await work();result.groups[id]=status;
}
async function drain(){await Promise.allSettled([...pending]);await Promise.resolve();await Promise.resolve();}
async function observation(tx,phase,expectBound){
 const rows=await tx.$queryRawUnsafe("SELECT pg_backend_pid()::integer AS pid,pg_current_xact_id()::text AS xid,EXISTS(SELECT 1 FROM pg_class WHERE relnamespace=pg_my_temp_schema() AND relname='b6_context') AS present,fl_b6.current_context() IS NOT NULL AS bound");
 assert.equal(rows.length,1);assert.equal(rows[0].present,expectBound);assert.equal(rows[0].bound,expectBound);
 result.observations.push({phase,pid:rows[0].pid,xid:rows[0].xid,contextPresent:rows[0].present,bound:rows[0].bound});
 return rows[0].pid;
}
async function auditIds(){
 return root.$transaction(async tx=>{
  await gateway.bindSupport(tx,m.tokens.A,'manage');
  return (await tx.auditLog.findMany({select:{id:true},orderBy:{id:'asc'}})).map(x=>x.id);
 });
}
const timer=setTimeout(()=>{client.$disconnect().finally(()=>process.exit(78));},Math.max(1,deadline-Date.now()));
async function main(){
 await client.$connect();
 await group('I01',async()=>{
  await deny(()=>root.$transaction(tx=>gateway.inspectAdministrator(tx,'INVALID_SYNTHETIC_BEARER_0000000000000000')),401);
  await deny(()=>root.$transaction(tx=>gateway.inspectAdministrator(tx,'session_A')),401);
  for(const key of ['EXPIRED','REVOKED'])await deny(()=>authenticated(key),401);
  await pgDenied('forgedInternalSession',()=>root.$transaction(tx=>tx.$queryRaw(sql(["SELECT fl_b6.session_proof(",")"],'session_A'))));
  await pgDenied('forgedTempObject',()=>root.$transaction(tx=>tx.$executeRawUnsafe('CREATE TEMP TABLE b6_context(proof jsonb)')));
  await root.$transaction(async tx=>{
   await tx.$queryRaw(sql(["SELECT set_config('app.tenant_id',",",true)"],'tenant_B'));
   await tx.$queryRaw(sql(["SELECT set_config('app.environment',",",true)"],'SANDBOX'));
   await observation(tx,'GUC_WITHOUT_BINDING',false);
   const rows=await tx.$queryRawUnsafe('SELECT id FROM public."SupportCase"');
   if(rows.length)throw new CrossScopeSuccess();
  });
  await pgDenied('forgedMetadata',()=>root.$transaction(tx=>tx.$executeRaw(sql([
   'INSERT INTO public."AuditLog"(id,"tenantId","actorType","actorId",action,resource,"resourceId",metadata,"requestId") VALUES(',
   ",'tenant_A','ADMIN','operator_A','SUPPORT_CASE_CREATED','SUPPORT_CASE','case_seed_A',",
   "::jsonb,'trace_fake_0001')"],'fake_audit_'+crypto.randomUUID(),JSON.stringify({tenantId:'tenant_A',environment:'TEST',actorId:'operator_A'})))));
  await pgDenied('conflictingRebind',()=>root.$transaction(async tx=>{
   await gateway.bindSupport(tx,m.tokens.A,'read');
   await tx.$queryRaw(sql(["SELECT fl_b6.bind_support(",", 'read')"],m.tokens.B));
  }));
 });
 let created;
 await group('I02',async()=>{
  created=await service.create(await authenticated('A',undefined,undefined,'POST'),'tenant_A',{traceId:'trace_0001',reason:'STATUS_QUESTION'});
  assert.equal(created.version,1);assert.equal(created.status,'OPEN');
  assert.equal((await service.get(await authenticated(),'tenant_A',created.id)).id,created.id);
  const listed=await service.list(await authenticated(),'tenant_A','trace_0001');
  assert.ok(listed.records.some(x=>x.id===created.id));
  await service.manage(await authenticated('A',undefined,undefined,'PATCH'),'tenant_A',created.id,{status:'IN_PROGRESS',resolution:null,version:1});
  const persisted=await service.get(await authenticated(),'tenant_A',created.id);
  assert.equal(persisted.status,'IN_PROGRESS');assert.equal(persisted.version,2);
  await service.manage(await authenticated('A',undefined,undefined,'PATCH'),'tenant_A',created.id,{status:'CLOSED',resolution:'EXPLAINED',version:2});
  const closed=(await service.list(await authenticated(),'tenant_A','trace_0001')).records.find(x=>x.id===created.id);
  assert.equal(closed.status,'CLOSED');assert.equal(closed.resolution,'EXPLAINED');assert.equal(closed.version,3);
 });
 await group('I03',async()=>{
  await deny(()=>authenticated('A','tenant_B'),403);
  await deny(()=>authenticated('A','tenant_A','SANDBOX'),403);
  const claimed=await authenticated();claimed.fastlinkAuth={...claimed.fastlinkAuth,tenantId:'tenant_B'};
  await deny(()=>service.create(claimed,'tenant_B',{traceId:'trace_0001',reason:'STATUS_QUESTION'}),403);
  const altered=await authenticated();altered.fastlinkAuth={...altered.fastlinkAuth,environment:'SANDBOX'};
  await deny(()=>service.list(altered,'tenant_A','trace_0001'),403);
  await root.$transaction(async tx=>{
   await gateway.bindSupport(tx,m.tokens.A,'read');
   const otherTenant=await tx.$queryRaw(sql(['SELECT id FROM public."SupportCase" WHERE "tenantId"='," AND environment='SANDBOX'"],'tenant_B'));
   const otherEnvironment=await tx.$queryRaw(sql(['SELECT id FROM public."SupportCase" WHERE environment=','::public."Environment"'],'SANDBOX'));
   if(otherTenant.length||otherEnvironment.length)throw new CrossScopeSuccess();
  });
  await pgDenied('crossTenantInsert',()=>root.$transaction(async tx=>{
   await gateway.bindSupport(tx,m.tokens.A,'create');
   await tx.$executeRaw(sql(['INSERT INTO public."SupportCase"(id,"tenantId",environment,"traceId",reason,status,"createdBy","assignedTo","updatedAt") VALUES(',
    ",'tenant_B','SANDBOX','trace_cross_0001','STATUS_QUESTION','OPEN','operator_A','operator_A',CURRENT_TIMESTAMP)"],'case_cross_'+crypto.randomUUID()));
  }));
  await pgDenied('crossEnvironmentInsert',()=>root.$transaction(async tx=>{
   await gateway.bindSupport(tx,m.tokens.A,'create');
   await tx.$executeRaw(sql(['INSERT INTO public."SupportCase"(id,"tenantId",environment,"traceId",reason,status,"createdBy","assignedTo","updatedAt") VALUES(',
    ",'tenant_A','SANDBOX','trace_cross_env_0001','STATUS_QUESTION','OPEN','operator_A','operator_A',CURRENT_TIMESTAMP)"],'case_cross_env_'+crypto.randomUUID()));
  }));
  await root.$transaction(async tx=>{
   await gateway.bindSupport(tx,m.tokens.A,'manage');
   const count=await tx.$executeRaw(sql(['UPDATE public."SupportCase" SET status=',',resolution=NULL,"closedAt"=NULL WHERE id=',''],'IN_PROGRESS','case_seed_B'));
   if(Number(count)!==0)throw new CrossScopeSuccess();
   result.crossScopeRls={selectRows:0,updateAffectedRows:0,meaning:'RLS_HIDDEN_ZERO_ROWS_NOT_A_FABRICATED_403'};
  });
 });
 await group('I04',async()=>{
  const rows=await client.$queryRawUnsafe('SELECT session_user::text AS login,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname=session_user');
  assert.equal(rows.length,1);assert.equal(rows[0].login,'b6_runtime');
  for(const k of ['rolsuper','rolbypassrls','rolcreaterole','rolcreatedb'])assert.equal(rows[0][k],false);
  const owners=await client.$queryRawUnsafe("SELECT pg_get_userbyid(c.relowner) AS owner FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('SupportCase','AuditLog')");
  assert.equal(owners.length,2);assert.ok(owners.every(x=>x.owner==='b6_business_owner'));
  const r=await authenticated('ADMIN_ONLY');assert.deepEqual(r.fastlinkAuth.permissions,['admin:read']);
  await deny(()=>service.list(r,'tenant_A','trace_0001'),403);
  await deny(()=>authenticated('INACTIVE'),401);
  for(const key of ['ASSIGNMENT_REVOKED','ASSIGNMENT_EXPIRED','ASSIGNMENT_FUTURE'])await deny(()=>authenticated(key),403);
  await pgDenied('setRoleOwner',()=>root.$transaction(tx=>tx.$executeRawUnsafe('SET LOCAL ROLE b6_business_owner')));
  await pgDenied('setRoleIdentity',()=>root.$transaction(tx=>tx.$executeRawUnsafe('SET LOCAL ROLE b6_identity_owner')));
 });
 await group('I05',async()=>{
  const before=await auditIds(),r=await authenticated();injectAuditFailure=true;
  try{await assert.rejects(()=>service.create(r,'tenant_A',{traceId:'trace_rollback',reason:'STATUS_QUESTION'}),
   e=>e.getStatus()===500&&e.getResponse().code==='SUPPORT_UNAVAILABLE');}
  finally{injectAuditFailure=false;}
  assert.equal(businessWrites,1);assert.equal(auditAttempts,1);assert.equal(faultState,'23502');
  const rows=await service.list(await authenticated(),'tenant_A','trace_rollback');assert.equal(rows.records.length,0);
  const after=await auditIds();assert.deepEqual(after,before);
  result.auditRollback={serverSqlState:faultState,businessWriteAffectedRows:businessWrites,auditAttempts,
   businessTraceRowsAfter:0,businessAuditBeforeSha256:digest(before),businessAuditAfterSha256:digest(after),
   independentHttpAndSessionTouch:'NOT_PART_OF_BUSINESS_ROLLBACK'};
 });
 await group('I06',async()=>{
  let escaped;
  await withSupportTransaction(w=>root.$transaction(w),auth,await authenticated(),'tenant_A','read',async access=>{escaped=access;});
  assert.throws(()=>escaped.get('case_seed_A'),e=>e.getStatus()===403);
  await root.$transaction(tx=>observation(tx,'AFTER_COMMIT',false));
  for(const key of ['A','B','A']){
   const tenant=key==='B'?'tenant_B':'tenant_A';
   const rows=await service.list(await authenticated(key),tenant,'trace_0001');
   assert.ok(rows.records.some(x=>x.id==='case_seed_'+key));
   assert.ok(rows.records.every(x=>x.id!=='case_seed_'+(key==='A'?'B':'A')));
  }
  await assert.rejects(()=>root.$transaction(async tx=>{
   await gateway.bindSupport(tx,m.tokens.A,'read');await observation(tx,'BEFORE_ROLLBACK',true);
   throw Error('SYNTHETIC_ROLLBACK');
  }),e=>e.message==='SYNTHETIC_ROLLBACK');
  await root.$transaction(tx=>observation(tx,'AFTER_ROLLBACK',false));
  lastServerError=await pgDenied('failedTransaction',()=>root.$transaction(async tx=>{
   await gateway.bindSupport(tx,m.tokens.A,'read');await observation(tx,'BEFORE_DATABASE_FAILURE',true);
   await tx.$queryRawUnsafe('SELECT 1/0');
  }),['22012']);
  await root.$transaction(tx=>observation(tx,'AFTER_DATABASE_FAILURE',false));
  function barrier(){let count=0,release;const gate=new Promise(resolve=>{release=resolve;});
   return async()=>{count++;if(count===3)release();await gate;};}
  const meet=barrier();
  const boundPids=await Promise.all(['A','B','A'].map(key=>root.$transaction(async tx=>{
   await observation(tx,'CONCURRENT_BEFORE_BIND',false);
   const proof=await gateway.bindSupport(tx,m.tokens[key],'read');
   const expected=key==='B'?'tenant_B':'tenant_A';assert.equal(proof.tenantId,expected);
   const pid=await observation(tx,'CONCURRENT_BOUND',true);await meet();
   const visible=await tx.supportCase.findMany({select:{id:true,tenantId:true,environment:true}});
   if(visible.some(x=>x.tenantId!==expected||x.environment!==(key==='B'?'SANDBOX':'TEST')))throw new CrossScopeSuccess();
   return pid;
  })));
  const finish=barrier();
  const cleanPids=await Promise.all([0,1,2].map(()=>root.$transaction(async tx=>{
   const pid=await observation(tx,'CONCURRENT_AFTER_COMMIT',false);await finish();return pid;
  })));
  assert.equal(new Set(boundPids).size,3);assert.deepEqual([...new Set(cleanPids)].sort(),[...new Set(boundPids)].sort());
 },'LIMITED_DIRECT_PRISMA_POOL_DEPLOYED_POOLER_UNVERIFIED');
 await group('I07',async()=>{
  const anon={headers:{},method:'GET',url:'/api/admin/mock'};
  await gateway.appendHttpAudit(w=>root.$transaction(w),anon,
   {requestId:'trace_anon_good_0001',action:'GET /api/admin/mock',outcome:'ERROR',statusCode:401});
  const normal=await authenticated();normal.headers['x-trace-id']='trace_admin_good_0001';
  const response={statusCode:200,setHeader:()=>{}};
  const context={getType:()=> 'http',switchToHttp:()=>({getRequest:()=>normal,getResponse:()=>response})};
  await lastValueFrom(new AuditInterceptor(root).intercept(context,{handle:()=>of({synthetic:true})}));
  await drain();assert.equal(normal.auditRecorded,true);
  const exceptionRequest=await authenticated();exceptionRequest.requestId='trace_admin_error_0001';
  let responseStatus,responseBody;
  const errorResponse={setHeader:()=>{},status(s){responseStatus=s;return this;},json(b){responseBody=b;return this;}};
  await new AuditExceptionFilter(root).catch(lastServerError,{switchToHttp:()=>({getRequest:()=>exceptionRequest,getResponse:()=>errorResponse})});
  assert.equal(responseStatus,503);assert.equal(responseBody.code,'DATABASE_UNAVAILABLE');
  assert.equal(exceptionRequest.auditRecorded,true);assert.ok(!JSON.stringify(responseBody).includes('1/0'));
  for(const key of ['EXPIRED','REVOKED']){
   const stale=await authenticated();stale.headers.authorization='Bearer '+m.tokens[key];
   await gateway.appendHttpAudit(w=>root.$transaction(w),stale,
    {requestId:key==='EXPIRED'?'trace_expired_http_0001':'trace_revoked_http_0001',
     action:'GET /api/admin/mock',outcome:'ERROR',statusCode:401});
  }
  const end=await authenticated();end.fastlinkAuth={...end.fastlinkAuth,actorType:'END_USER'};
  const before=transactions;
  await assert.rejects(()=>gateway.appendHttpAudit(w=>root.$transaction(w),end,
   {requestId:'trace_end_0001',action:'GET /api/v1/cards',outcome:'SUCCESS',statusCode:200}),
   e=>e instanceof gateway.AuditCompatibilityBlocked&&e.getStatus()===503);
  assert.equal(transactions,before);
  await assert.rejects(()=>root.$transaction(tx=>gateway.readCardAudit(tx,'trace_0001')),
   e=>e.getStatus()===503&&e.getResponse().code==='AUDIT_IDENTITY_NOT_BOUND');
 },'LIMITED_END_USER_HMAC_AND_TRACE_BLOCKED_NO_HTTP_LISTENER');
 result.status='LOCAL_ADMIN_CANDIDATE_VALIDATED_PENDING_TARGET_FINGERPRINT_AND_RETIREMENT';
}
main().catch(e=>{
 result.failureClass=e?.constructor?.name||'UNKNOWN';result.status='STOP';
 if(e instanceof CrossScopeSuccess)result.p0='CONFIRMED_LOCAL_CROSS_SCOPE_SUCCESS_STOP_NO_EXPANSION';
 process.exitCode=78;
}).finally(async()=>{
 await drain();await client.$disconnect();clearTimeout(timer);
 fs.writeFileSync('/task/evidence/runtime/runtime-result.json',JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
 // No raw exceptions, request bodies, bearer, URL or SQL parameters on stdout.
});
