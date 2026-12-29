const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=__dirname,dir=path.join(root,'backend-overlay/launch');
function load(file,mode='ADMIN_ONLY',cache=new Map()){
 if(cache.has(file))return cache.get(file);
 const exports={};cache.set(file,exports);
 const req=name=>name==='./preview-profile'?{adminOnlyPreview:()=>mode==='ADMIN_ONLY'}:name==='./wallet-readonly-scope'?{walletOnlyPreview:()=>mode==='WALLET_ONLY'}:load(path.join(dir,name+'.js'),mode,cache);
 vm.runInThisContext('(function(exports,require){'+fs.readFileSync(file,'utf8')+'\n})',{filename:file})(exports,req);return exports;
}
const original=load(path.join(root,'backend-release/dist-preview/src/launch/preview-readonly-policy.js'));
const fixed=load(path.join(dir,'preview-readonly-policy.js'));
const base='/api/admin/tenants/b9_tenant_A_20261016';
const reads=[base,...['ledger/accounts','ledger/journals','ledger/trial-balance','settlement/liquidity','settlement/reconciliation','settlement/trial-balance','wallet/transactions','wallet/asset-summary','wallet/operations'].map(s=>base+'/'+s+'?environment=TEST')];
const results=[];function test(name,fn){fn();results.push({name,status:'PASS'})}
test('Same real missing preview layer: original rejects all ten approved GETs; minimal candidate passes exactly those routes',()=>{for(const p of reads){assert.equal(original.previewRequestAllowed(p,'GET'),false);assert.equal(fixed.previewRequestAllowed(p,'GET'),true)}});
test('Cross-tenant/global/foreign-environment/missing-environment/duplicate-query/unknown-field remain denied',()=>{for(const p of [base.replace('tenant_A','tenant_B')+'/ledger/accounts?environment=TEST','/api/admin/tenants',base+'/ledger/accounts?environment=PRODUCTION',base+'/ledger/accounts',base+'/ledger/accounts?environment=TEST&environment=TEST',base+'/ledger/accounts?environment=TEST&tenantId=other'])assert.equal(fixed.previewRequestAllowed(p,'GET'),false)});
test('New product routes remain GET only; Provider and card financial reads remain outside the approved route set',()=>{for(const p of reads)for(const m of ['POST','PUT','PATCH','DELETE'])assert.equal(fixed.previewRequestAllowed(p,m),false);for(const p of [base+'/cards/card_A/balance',base+'/cards/card_A/transactions',base+'/wallet/transfer'])assert.equal(fixed.previewRequestAllowed(p,'GET'),false)});
test('Existing normal Admin login/logout/me/card snapshot routing is unchanged',()=>{for(const [p,m] of [['/api/admin/auth/login','POST'],['/api/admin/auth/logout','POST'],['/api/admin/auth/me','GET'],[base+'/cards/b10_card_A_20261017/snapshot','GET']])assert.equal(fixed.previewRequestAllowed(p,m),original.previewRequestAllowed(p,m))});
test('Wallet-only routing does not gain restored Admin routes',()=>{const a=load(path.join(dir,'preview-readonly-policy.js'),'WALLET_ONLY');for(const p of reads)assert.equal(a.previewRequestAllowed(p,'GET'),false)});
const out={mode:'NEW_PREVIEW_PRODUCT_ROUTING_LAYER_ONLY',checks:results,pass:results.length,fail:0,productionIdentityOrRlsTests:false,permissionsChanged:false,sqlExecuted:false};fs.writeFileSync(path.join(root,'PREVIEW-LAYER-TARGETED-RESULT.json'),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));
