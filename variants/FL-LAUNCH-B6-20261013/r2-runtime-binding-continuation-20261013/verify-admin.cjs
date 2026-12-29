'use strict';
// STATIC CANDIDATE: real PostgreSQL/Prisma plus the inherited compiled R1 handlers.
// No HTTP listener, providers, query event logging, recompilation or new test groups.
const fs=require('node:fs'),assert=require('node:assert/strict');
if(process.version!=='v22.22.1'||process.arch!=='arm64'||process.platform!=='linux')throw Error('NODE_PLATFORM');
if(require('@prisma/client/package.json').version!=='6.19.3')throw Error('PRISMA_VERSION');
const m=JSON.parse(fs.readFileSync('/task/runtime-private/runtime.json','utf8'));
const deadline=Date.parse(m.expiresAt);
if(!Number.isFinite(deadline)||Date.now()>=deadline)throw Error('MATERIAL_EXPIRED');
process.env.PRISMA_QUERY_ENGINE_LIBRARY='/task/bundle/engine/libquery_engine.so.node';
const url=new URL('postgresql://127.0.0.1:5432/b6_r2');
url.username='b6_runtime';url.password=m.password;
url.searchParams.set('connection_limit','3');url.searchParams.set('pool_timeout','10');
process.env.DATABASE_URL=url.toString(); // Child memory only, never Docker environment/argv/log.
require('reflect-metadata');
const {PrismaService}=require('./compiled/prisma/prisma.service');
const {SupportCaseService}=require('./compiled/support-cases/support-case.service');
const {AdminBearerGuard}=require('./compiled/admin-auth/admin-bearer.guard');
const {AdminAuthService}=require('./compiled/admin-auth/admin-auth.service');
const {withSupportTransaction}=require('./compiled/support-cases/support-transaction');
const gateway=require('./compiled/support-cases/database-identity');
const client=new PrismaService(),pending=new Set();
let injectAuditFailure=false,transactions=0;
const root=new Proxy(client,{get(target,key){
 if(key!=='$transaction'){const v=target[key];return typeof v==='function'?v.bind(target):v;}
 return work=>{
  transactions++;
  const p=target.$transaction(tx=>work(injectAuditFailure?new Proxy(tx,{get(t,k){
   if(k!=='auditLog')return Reflect.get(t,k);
   // I05 only: actual database NOT NULL failure, not a mocked database operation.
   return {create:a=>t.auditLog.create({...a,data:{...a.data,requestId:null}})};
  }}):tx));
  pending.add(p);p.then(()=>pending.delete(p),()=>pending.delete(p));return p;
 };
}});
const auth={hash:AdminAuthService.prototype.hash};
const service=new SupportCaseService(root,auth),guard=new AdminBearerGuard(root,auth);
const result={scope:'LOCAL_REAL_PG_COMPILED_R1_HANDLERS_ONLY',groups:{},status:'STOP',endUser:'BLOCKED',
 actualPooler:'DIRECT_PRISMA_POOL_NOT_DEPLOYED_POOLER',secretValuesIncluded:false};
function req(key='A',tenantId=key==='B'?'tenant_B':'tenant_A',environment=key==='B'?'SANDBOX':'TEST'){
 return {method:'GET',url:`/api/admin/tenants/${tenantId}/support-cases`,params:{tenantId},query:{},body:{},
  headers:{authorization:'Bearer '+m.tokens[key]},requestId:'trace_0001'};
}
async function authenticated(key='A',tenant,environment){
 const r=req(key,tenant,environment);
 if(environment!==undefined)r.query.environment=environment;
 await guard.canActivate({switchToHttp:()=>({getRequest:()=>r})});return r;
}
const deny=(work,status)=>assert.rejects(work,e=>typeof e.getStatus==='function'&&e.getStatus()===status);
async function group(id,work,status='PASS_LOCAL_RUNTIME'){
 if(Date.now()>=deadline)throw Error('DEADLINE');await work();result.groups[id]=status;
}
const timer=setTimeout(()=>{client.$disconnect().finally(()=>process.exit(78));},Math.max(1,deadline-Date.now()));
async function main(){
 await client.$connect();
 await group('I01',async()=>{
  await deny(()=>root.$transaction(tx=>gateway.inspectAdministrator(tx,'INVALID_SYNTHETIC_BEARER_0000000000000000')),401);
  for(const k of ['EXPIRED','REVOKED'])await deny(()=>authenticated(k),401);
  await assert.rejects(()=>root.$transaction(tx=>tx.$executeRawUnsafe('CREATE TEMP TABLE b6_context(proof jsonb)')),
   e=>e.code==='P2010'&&e.meta?.code==='42501');
 });
 let created;
 await group('I02',async()=>{
  const r=await authenticated();created=await service.create(r,'tenant_A',{traceId:'trace_0001',reason:'STATUS_QUESTION'});
  assert.equal((await service.get(await authenticated(),'tenant_A',created.id)).id,created.id);
 });
 await group('I03',async()=>{
  await deny(()=>authenticated('A','tenant_B'),403);
  await deny(()=>authenticated('A','tenant_A','SANDBOX'),403);
  const claimed=await authenticated();claimed.fastlinkAuth={...claimed.fastlinkAuth,tenantId:'tenant_B'};
  await deny(()=>service.create(claimed,'tenant_B',{traceId:'trace_0001',reason:'STATUS_QUESTION'}),403);
  const altered=await authenticated();altered.fastlinkAuth={...altered.fastlinkAuth,environment:'SANDBOX'};
  await deny(()=>service.list(altered,'tenant_A','trace_0001'),403);
 });
 await group('I04',async()=>{
  const rows=await client.$queryRawUnsafe("SELECT session_user::text AS login,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname=session_user");
  assert.equal(rows.length,1);assert.equal(rows[0].login,'b6_runtime');
  for(const k of ['rolsuper','rolbypassrls','rolcreaterole','rolcreatedb'])assert.equal(rows[0][k],false);
  const owners=await client.$queryRawUnsafe("SELECT pg_get_userbyid(c.relowner) AS owner FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('SupportCase','AuditLog')");
  assert.equal(owners.length,2);assert.ok(owners.every(x=>x.owner==='b6_business_owner'));
  const r=await authenticated('ADMIN_ONLY');assert.deepEqual(r.fastlinkAuth.permissions,['admin:read']);
  await deny(()=>service.list(r,'tenant_A','trace_0001'),403);
 });
 await group('I05',async()=>{
  const r=await authenticated();injectAuditFailure=true;
  try {await assert.rejects(()=>service.create(r,'tenant_A',{traceId:'trace_rollback',reason:'STATUS_QUESTION'}),
   e=>e.getStatus()===500&&e.getResponse().code==='SUPPORT_UNAVAILABLE');}
  finally{injectAuditFailure=false;}
  const rows=await service.list(await authenticated(),'tenant_A','trace_rollback');assert.equal(rows.records.length,0);
  result.auditRollbackFault='REQUIRED_REQUEST_ID_NULL_REAL_DB_REJECTION';
 });
 await group('I06',async()=>{
  let escaped;
  await withSupportTransaction(w=>root.$transaction(w),auth,await authenticated(),'tenant_A','read',async access=>{escaped=access;});
  assert.throws(()=>escaped.get('case_seed_A'),e=>e.getStatus()===403);
  for(const k of ['A','B','A']){
   const tenant=k==='B'?'tenant_B':'tenant_A';
   const rows=await service.list(await authenticated(k),tenant,'trace_0001');
   assert.ok(rows.records.some(x=>x.id==='case_seed_'+k));
   assert.ok(rows.records.every(x=>x.id!=='case_seed_'+(k==='A'?'B':'A')));
  }
  await Promise.all(['A','B','A'].map(async k=>{
   const tenant=k==='B'?'tenant_B':'tenant_A';
   const r=await authenticated(k);
   await root.$transaction(async tx=>{
    const before=await tx.$queryRawUnsafe('SELECT fl_b6.current_context() AS proof');assert.equal(before[0].proof,null);
   });
   const rows=await service.list(r,tenant,'trace_0001');assert.ok(rows.records.some(x=>x.id==='case_seed_'+k));
  }));
 });
 await group('I07',async()=>{
  await gateway.appendHttpAudit(w=>root.$transaction(w),{headers:{},method:'GET',url:'/api/admin/mock'},
   {requestId:'trace_anon_0001',action:'GET /api/admin/mock',outcome:'ERROR',statusCode:401});
  const r=await authenticated();r.fastlinkAuth={...r.fastlinkAuth,actorType:'END_USER'};
  const before=transactions;
  await assert.rejects(()=>gateway.appendHttpAudit(w=>root.$transaction(w),r,
   {requestId:'trace_end_0001',action:'GET /api/v1/cards',outcome:'SUCCESS',statusCode:200}),
   e=>e instanceof gateway.AuditCompatibilityBlocked&&e.getStatus()===503);
  assert.equal(transactions,before);
  await assert.rejects(()=>root.$transaction(tx=>gateway.readCardAudit(tx,'trace_0001')),
   e=>e.getStatus()===503&&e.getResponse().code==='AUDIT_IDENTITY_NOT_BOUND');
 },'LIMITED_END_USER_PROOF_BLOCKED');
 result.status='LOCAL_ADMIN_CANDIDATE_VALIDATED_PENDING_TARGET_FINGERPRINT_AND_RETIREMENT';
}
main().catch(e=>{result.failureClass=e?.constructor?.name||'UNKNOWN';result.status='STOP';process.exitCode=78;})
 .finally(async()=>{
  await Promise.allSettled([...pending]);
  await client.$disconnect();clearTimeout(timer);
  fs.writeFileSync('/task/evidence/runtime-result.json',JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  // No raw exception, response, token, URL, SQL parameters or customer data on stdout.
 });
