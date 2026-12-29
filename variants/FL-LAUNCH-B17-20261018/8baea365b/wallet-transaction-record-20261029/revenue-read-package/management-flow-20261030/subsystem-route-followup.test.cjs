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
let useFollowup=false;const modules=new Map();function load(file){file=path.resolve(file);if(modules.has(file))return modules.get(file).exports;const module={exports:{}};modules.set(file,module);let input=fs.readFileSync(file,'utf8');if(useFollowup&&path.basename(file)==='AdminApp.tsx')input=fs.readFileSync(path.join(__dirname,'followup/AdminApp.tsx'),'utf8');if(path.basename(file)==='AdminApp.tsx')input+='\nexport {AuthenticatedAdmin,OperationsWorkspace};\n';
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

test('subsystem product link: original URL mismatch reproduced; one-line followup synchronizes URL and page',async()=>{
 const run=async(Component,expected)=>{reset();window.history.url='https://local.invalid/?view=subsystems';api.managementRead=async(...a)=>a[4]==='capabilities'?{tenantId:tenant,environment:'TEST',kind:'SOURCE_CONTRACT_MAP',runtimeHealthVerified:false,data:[{module:'产品模板',page:'programs',contract:'management/products',basis:'LOCAL SYNTHETIC SOURCE MAP',scope:'LOCAL_TEST_ONLY'}]}:page([],a[5]);let r;await act(async()=>{r=Renderer.create(React.createElement(Component,{session,onLogout(){},invalidateSession(){}}))});await flush();await click(r,'打开模块');assert.ok(text(r.toJSON()).includes('卡项目管理'));assert.equal(new URL(window.history.url).searchParams.get('view'),expected);await act(async()=>r.unmount());};
 await run(AuthenticatedAdmin,'subsystems');useFollowup=true;modules.clear();const updated=load(path.join(root,'src/AdminApp.tsx')).AuthenticatedAdmin;await run(updated,'programs');
});
