const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const root=path.join(__dirname,'source'),req=require('node:module').createRequire(path.join(root,'package.json'));
const React=req('react'),Renderer=req('react-test-renderer'),ts=req('typescript'),{act}=Renderer;
const tenant='b9_tenant_A_20261016',time='2026-10-30T00:00:00Z';
const session={accessToken:'LOCAL_NON_AUTHENTICATING_TEST_MARKER',expiresAt:new Date(Date.now()+3600000).toISOString(),user:{id:'local-synthetic-admin',email:'mock@synthetic.invalid',tenantId:tenant,environment:'TEST',roles:['TEST_ADMIN'],permissions:['admin:read']}};
const calls=[];let api={},merchantFailure=false,missingMerchant=false,eventFailure=false,userFailure=false;
const page=(rows,q={limit:25,offset:0})=>({data:rows.slice(q.offset??0,(q.offset??0)+(q.limit??25)),total:rows.length,limit:q.limit??25,offset:q.offset??0});
const merchantRows=Array.from({length:11},(_,i)=>({id:'LOCAL_MERCHANT_'+String(i+1).padStart(2,'0'),name:'LOCAL SYNTHETIC',tenantId:tenant,environment:'TEST',status:'SUSPENDED',createdAt:time}));
const eventRow={id:'LOCAL_EVENT_11',eventType:'LOCAL_SYNTHETIC_EVENT',status:'PROCESSED',attempts:1,traceId:'LOCAL_TRACE_11',createdAt:time};
const userRow={userId:'LOCAL_CUSTOMER_A',tenantId:tenant,environment:'TEST',kycStatus:'APPROVED',createdAt:time};
function reset(){calls.length=0;merchantFailure=false;missingMerchant=false;eventFailure=false;userFailure=false;api={
 tenant:async()=>({id:tenant,legalName:'LOCAL SYNTHETIC',brandName:'LOCAL',environment:'TEST'}),
 merchants:async(...a)=>{const q=a[4]??{};calls.push({method:'merchants',q});return page((missingMerchant?[]:merchantRows).filter(x=>!q.search||x.id.includes(q.search)),q)},
 merchantDetail:async(...a)=>{calls.push({method:'merchantDetail',id:a[4]});if(merchantFailure)throw Error('LOCAL_DETAIL_404');return merchantRows.find(x=>x.id===a[4])},
 merchantPayments:async(...a)=>{calls.push({method:'merchantPayments',q:a[4]});return page([],a[4])},
 apiClients:async(...a)=>page([],a[3]), events:async(...a)=>{calls.push({method:'events',q:a[4]});return page([eventRow],a[4])},
 event:async()=>{calls.push({method:'eventDetail'});if(eventFailure)throw Error('LOCAL_DETAIL_503');return eventRow},
 adminUsers:async(...a)=>{calls.push({method:'users',q:a[4]});return page([userRow],a[4])},
 adminUserDirectoryDetail:async()=>{calls.push({method:'userDetail'});if(userFailure)throw Error('LOCAL_DETAIL_404');return userRow},
};}
global.window={location:{search:'?view=subsystems',href:'https://local.invalid/?view=subsystems'},history:{replaceState(_a,_b,url){this.url=String(url)}}};
const originalFormData=global.FormData;global.FormData=class {constructor(values){this.values=values}get(key){return this.values[key]??null}};
const dummyNames={AdminKycPanel:'KYC',CardConfigurationPanel:'CONFIG',TenantCreatePanel:'TENANT',BuildIdentityLabel:'BUILD',RevenueReadWorkspace:'REVENUE',SupportReadWorkspace:'SUPPORT',WalletAccountHistoryWorkspace:'HISTORY',DigitalAssetFundsWorkspace:'ASSETS',LedgerWorkspace:'LEDGER',WalletOperationsWorkspace:'OPERATIONS',WalletTransactionsWorkspace:'TRANSACTIONS',TenantDirectory:'TENANTS',RiskReadWorkspace:'RISK'};
const modules=new Map();function load(file){file=path.resolve(file);if(modules.has(file))return modules.get(file).exports;const module={exports:{}};modules.set(file,module);let input=fs.readFileSync(file,'utf8');if(path.basename(file)==='AdminApp.tsx')input+='\nexport {AuthenticatedAdmin,OperationsWorkspace};\n';
const output=ts.transpileModule(input,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},fileName:file,reportDiagnostics:true});const errors=(output.diagnostics??[]).filter(x=>x.category===ts.DiagnosticCategory.Error);assert.equal(errors.length,0,'syntactic diagnostics: '+file);
const localRequire=name=>{if(name==='./productionApi')return {ApiError:class extends Error{},DEFAULT_API:'/api',productionApi:new Proxy({},{get(_t,k){return api[k]??(()=>{throw Error('UNREGISTERED_MOCK_API:'+String(k))})}})};
if(name==='./runtimeConfig')return {runtimeConfig:{previewReadOnly:true,environment:'TEST',apiUrl:'/api',buildSha:'0'.repeat(40)}};
if(name.endsWith('.css'))return {};
const base=name.split('/').pop();if(dummyNames[base])return {[base]:props=>React.createElement('section',{'data-test-stub':base},dummyNames[base]+(props.initialUserId??''))};
if(!name.startsWith('.'))return req(name);let next=path.resolve(path.dirname(file),name);if(!fs.existsSync(next)){next=['.tsx','.ts','.js'].map(e=>next+e).find(fs.existsSync);if(!next)throw Error('Import missing: '+name)}return load(next)};
vm.runInThisContext('(function(require,module,exports){'+output.outputText+'\n})',{filename:file})(localRequire,module,module.exports);return module.exports;}
const {FullAdminReadWorkspace}=load(path.join(root,'src/FullAdminReadWorkspace.tsx'));
const {AuthenticatedAdmin,OperationsWorkspace}=load(path.join(root,'src/AdminApp.tsx'));
const flush=async()=>act(async()=>{for(let i=0;i<5;i++)await Promise.resolve()});
const text=node=>typeof node==='string'?node:Array.isArray(node)?node.map(text).join(''):node&&node.children?node.children.map(text).join(''):'';
const buttons=r=>r.root.findAllByType('button');const button=(r,label)=>{const hit=buttons(r).filter(x=>text(x)===label);assert.equal(hit.length,1,'button '+label);return hit[0]};
const click=async(r,label)=>{await act(async()=>button(r,label).props.onClick());await flush()};
const submit=async(r,values)=>{const f=r.root.findAllByType('form').at(-1);await act(async()=>f.props.onSubmit({preventDefault(){},currentTarget:values}));await flush()};
const tableText=r=>r.root.findAllByType('table').map(text).join('|');
const field=(r,name)=>r.root.findAll(x=>x.type==='input'&&x.props.name===name).at(-1);

const {ManagementCatalogWorkspace}=load(path.join(root,'src/ManagementCatalogWorkspace.tsx'));
const originalRows=[
 {module:'产品模板',page:'programs',contract:'management/products',basis:'CardProductTemplate existing read columns',scope:'PERSISTED_TEMPLATE_READ'},
 {module:'角色成员目录',page:'permissions',contract:'management/roles',basis:'Read candidate only; requires exact 14-column and row-isolation approval',scope:'PERMISSION_GAP'},
 {module:'实际收入与分成',page:'revenue',contract:null,basis:'fixed DEV catalog confirms FeeAssessment and CustomerReferral missing',scope:'STRUCTURE_OR_PERMISSION_GAP'}
];for(const r of originalRows)Object.freeze(r);Object.freeze(originalRows);
const snapshot=JSON.stringify(originalRows);
const mapReply=()=>({tenantId:tenant,environment:'TEST',kind:'SOURCE_CONTRACT_MAP',runtimeHealthVerified:false,data:originalRows});
const setup=()=>{reset();api.me=async()=>session.user;api.managementRead=async(...a)=>{calls.push({method:'managementRead',mode:a[4]});return a[4]==='capabilities'?mapReply():page([],a[5])};};
const visibleText=node=>typeof node==='string'?node:Array.isArray(node)?node.map(visibleText).join(''):!node?'':node.type==='details'&&!node.props?.open?node.children.filter(c=>c?.type==='summary').map(visibleText).join(''):(node.children??[]).map(visibleText).join('');
const openMapRow=async(r,module)=>{const row=r.root.findAllByType('tr').find(x=>text(x.children[0])===module);assert.ok(row,module);await act(async()=>row.findByType('button').props.onClick());await flush()};
test('map product and role navigation synchronizes view, visible page and return URL',async()=>{
 setup();let r;await act(async()=>{r=Renderer.create(React.createElement(AuthenticatedAdmin,{session,onLogout(){},invalidateSession(){}}))});await flush();
 for(const [module,view,title] of [['产品模板','programs','卡项目管理'],['角色成员目录','permissions','Role Management']]){
  await openMapRow(r,module);assert.equal(new URL(window.history.url).searchParams.get('view'),view);assert.equal(text(r.root.findByType('h1')),title);
  await click(r,'子系统中心');assert.equal(new URL(window.history.url).searchParams.get('view'),'subsystems');assert.equal(text(r.root.findByType('h1')),'子系统中心');
 }
 await act(async()=>r.unmount());
});
test('historical notice replaces current-gap diagnosis while exact raw DTO remains traceable and unmodified',async()=>{
 setup();let r;await act(async()=>{r=Renderer.create(React.createElement(ManagementCatalogWorkspace,{session,tenantId:tenant,mode:'capabilities',onUnauthorized(){},onNavigate(){}}))});await flush();const shown=visibleText(r.toJSON());
 assert.match(shown,/历史静态合同地图/);assert.match(shown,/不是当前数据库结构、角色权限或服务健康检查/);assert.match(shown,/快照日期：服务端未提供/);assert.match(shown,/费用记录不等于已实现收入/);
 assert(!shown.includes('PERMISSION_GAP'));assert(!shown.includes('STRUCTURE_OR_PERMISSION_GAP'));assert(!shown.includes('confirms FeeAssessment'));assert(!shown.includes('PASS'));
 const original=r.root.findAllByType('details').find(x=>Object.hasOwn(x.props,'data-original-source-contract-map'));assert.ok(original);assert.notEqual(original.props.open,true);assert.deepEqual(JSON.parse(text(original.findByType('pre'))),originalRows);assert.equal(JSON.stringify(originalRows),snapshot);await act(async()=>r.unmount());
});
test('real HTTP error remains visible instead of being replaced by a historical-map success',async()=>{
 setup();api.managementRead=async()=>{throw Error('Map read failed · HTTP 503 · Trace LOCAL_MAP_503')};let r;await act(async()=>{r=Renderer.create(React.createElement(ManagementCatalogWorkspace,{session,tenantId:tenant,mode:'capabilities',onUnauthorized(){}}))});await flush();assert.ok(text(r.toJSON()).includes('HTTP 503'));assert.ok(r.root.findAll(x=>x.props.role==='alert').length);assert.equal(r.root.findAllByType('table').length,0);assert.equal(r.root.findAllByType('details').length,0);await act(async()=>r.unmount());
});
test('invalid scope or runtime-health assertion still fails the original contract',async()=>{
 for(const patch of [{tenantId:'OTHER_SYNTHETIC_TENANT'},{runtimeHealthVerified:true}]){
  setup();api.managementRead=async()=>({...mapReply(),...patch});let r;await act(async()=>{r=Renderer.create(React.createElement(ManagementCatalogWorkspace,{session,tenantId:tenant,mode:'capabilities',onUnauthorized(){}}))});await flush();assert.ok(text(r.toJSON()).includes('源码合同地图不匹配'));assert.equal(r.root.findAllByType('table').length,0);await act(async()=>r.unmount());
 }
});
test('presentation-only rerender does not add reads or polling',async()=>{
 setup();let r;const props={session,tenantId:tenant,mode:'capabilities',onUnauthorized(){}};await act(async()=>{r=Renderer.create(React.createElement(ManagementCatalogWorkspace,props))});await flush();const before=calls.length;await act(async()=>r.update(React.createElement(ManagementCatalogWorkspace,{...props,onNavigate(){}})));await flush();assert.equal(calls.length,before);assert.equal(before,1);await act(async()=>r.unmount());
});
