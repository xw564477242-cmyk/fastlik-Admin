const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const {createRequire}=require('node:module');
const local=createRequire(path.join(__dirname,'package.json'));const ts=local('typescript');const React=local('react');const {act,create}=local('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const config={previewReadOnly:true,environment:'TEST',apiUrl:'/api',buildSha:'e1868a60ce2ecc518624552bcba67b5ed4f2d262',buildIdentity:{candidateId:'FL-LAUNCH-B17-20261025-offline',sourceCommit:'e1868a60ce2ecc518624552bcba67b5ed4f2d262',status:'OFFLINE',displayLabel:'OFFLINE CANDIDATE'}};
let url=new URL('https://offline.invalid/');globalThis.window={location:{search:'',href:url.href},history:{replaceState(_a,_b,next){url=new URL(next);window.location.search=url.search;window.location.href=url.href}},setTimeout,clearTimeout};
const cache=new Map();const compiledErrors=[];
function load(file){
 file=path.resolve(__dirname,'src',file);if(!path.extname(file))file=fs.existsSync(file+'.tsx')?file+'.tsx':file+'.ts';
 if(cache.has(file))return cache.get(file).exports;
 if(file.endsWith('/runtimeConfig.ts'))return {runtimeConfig:config};if(file.endsWith('.css'))return {};
 const source=fs.readFileSync(file,'utf8');const c=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
 compiledErrors.push(...(c.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error));
 const m={exports:{}};cache.set(file,m);
 const req=id=>id.startsWith('.')?load(path.resolve(path.dirname(file),id)):local(id);
 vm.runInThisContext('(function(require,module,exports){'+c.outputText+'\n})',{filename:file})(req,m,m.exports);return m.exports;
}
const calls=[];let responseStatus=200;
const session={accessToken:'offline-fixture-not-a-credential',tokenType:'Bearer',expiresInSeconds:3600,expiresAt:'2099-01-01T00:00:00.000Z',user:{id:'offline_admin_A',email:'offline_admin_A@synthetic.invalid',tenantId:'offline_tenant_A',environment:'TEST',roles:['TENANT_ADMIN'],permissions:['*']}};
const card={id:'offline_card_A',customerId:'offline_customer_A',environment:'TEST',type:'VIRTUAL',status:'ACTIVE',maskedPan:'************4242',last4:'4242',expiryMonth:12,expiryYear:2030,currency:'USD',alias:'Offline inherited Card Center',createdAt:'2026-10-01T00:00:00.000Z',updatedAt:'2026-10-01T00:00:00.000Z'};
globalThis.fetch=async (target,options={})=>{calls.push({path:target,method:options.method||'GET'});if(target==='/api/admin/auth/login')return Response.json(session);if(target==='/api/admin/auth/logout')return Response.json({revoked:true});if(target==='/api/admin/tenants/offline_tenant_A/cards/offline_card_A/snapshot')return Response.json(responseStatus===200?card:{message:'Read refused'},{status:responseStatus,headers:{'x-trace-id':'offline-trace-only'}});throw new Error('UNEXPECTED_OFFLINE_FETCH '+target)};
function text(node){if(node===null||node===undefined||typeof node==='boolean')return '';if(typeof node==='string'||typeof node==='number')return String(node);return (node.children||[]).map(text).join('');}
let tree;const checks=[];function pass(name){checks.push({name,status:'PASS'});}
const button=name=>tree.root.findAllByType('button').find(x=>text(x)===name);
async function navigate(name){await act(async()=>button(name).props.onClick());}
(async()=>{
 const App=load('AdminApp').default;await act(async()=>{tree=create(React.createElement(App));});
 const fields=tree.root.findAllByType('input');await act(async()=>{fields[0].props.onChange({target:{value:'offline_tenant_A'}});fields[1].props.onChange({target:{value:'offline_admin_A@synthetic.invalid'}});fields[2].props.onChange({target:{value:'offline-password-placeholder'}});});await act(async()=>{await tree.root.findByType('form').props.onSubmit({preventDefault(){}});});
 const nav=tree.root.findByType('aside').findByType('nav').findAllByType('button');assert.equal(nav.length,17);assert.equal(tree.root.findAllByType('aside').length,1);assert(!text(tree.toJSON()).includes('FastLink 用户与客服工作台'));assert.equal(calls.length,1);pass('Login mounts inherited 17-menu AuthenticatedAdmin, without global tenant or dashboard reads');
 for(const name of ['Freeze','Unfreeze','读取余额快照','读取限额快照','读取交易'])assert.equal(button(name).props.disabled,true);assert(!text(tree.toJSON()).includes('提交并批准开卡'));pass('Preview does not expose mutation or unconnected Card actions, even with wildcard fixture permission');
 const lookup=tree.root.findAllByType('input').find(x=>x.props.placeholder==='输入 Railway 数据库中的 Card ID');await act(async()=>lookup.props.onChange({target:{value:'offline_card_A'}}));await act(async()=>tree.root.findByType('form').props.onSubmit({preventDefault(){}}));assert(text(tree.toJSON()).includes(card.alias));assert.equal(calls.at(-1).path,'/api/admin/tenants/offline_tenant_A/cards/offline_card_A/snapshot');pass('Original CardWorkspace and actual productionApi render a synthetic snapshot through the unchanged allowed path');
 responseStatus=403;await act(async()=>tree.root.findByType('form').props.onSubmit({preventDefault(){}}));assert(!text(tree.toJSON()).includes(card.alias));assert(text(tree.toJSON()).includes('could not be verified for the current Admin scope'));pass('Snapshot refusal clears previous data and presents an authorization error');
 const before=calls.length;for(const name of ['平台总览','租户与合作方','卡项目管理','Card History','资金池与清算','业务运营看板','Merchant / Testing','Developer Sandbox','API 与 Webhook','风控与合规','系统设置与审计']){await navigate(name);assert(text(tree.toJSON()).includes('当前预览只读链路尚未接通'));}assert.equal(calls.length,before);pass('Unconnected inherited modules remain navigable with explicit limits and zero business requests');
 await navigate('子系统中心');assert(!text(tree.toJSON()).includes('CONNECTED'));assert(text(tree.toJSON()).includes('SOURCE_MAPPED'));pass('Static source mappings do not claim runtime CONNECTED');
 await navigate('终端用户运营');assert(text(tree.toJSON()).includes('User / KYC'));await navigate('Wallet Operations');assert(text(tree.toJSON()).includes('只读路径尚未接入'));assert.equal(calls.length,before);pass('Existing KYC surface is retained; wallet operations are explicit unavailable, not empty records');
 const api=load('productionApi').productionApi;const count=calls.length;await assert.rejects(()=>api.freezeCard('/api','offline-fixture-not-a-credential','offline_tenant_A','offline_card_A'));await assert.rejects(()=>api.treasury('/api','offline-fixture-not-a-credential','offline_tenant_A','TEST'));assert.equal(calls.length,count);pass('Existing browser route guard still blocks direct write and unapproved GET before fetch');
 assert.equal(compiledErrors.length,0);await act(async()=>tree.unmount());
 const result={mode:'OFFLINE_MOCK_ONLY',checks,pass:checks.length,fail:0,externalRequests:0,realLoginAndData:'NOT_VERIFIED',priorTestsRerun:false};fs.writeFileSync(path.join(__dirname,'TARGETED-RESULT.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
