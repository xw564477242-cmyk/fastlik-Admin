const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const {create, act} = require('react-test-renderer');
const cache = new Map();
function load(file) {
  file = path.resolve(__dirname, '../src', file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = {exports:{}};cache.set(file,module);
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
  const localRequire = name => {
    if(name === './adminWalletTransactionClient') return {adminWalletTransactionHttpTransport:()=>{throw Error('unapproved network')}};
    if(name.startsWith('.')) {
      const base=path.resolve(path.dirname(file),name);
      return load(path.extname(base)?base:base+(fs.existsSync(base+'.tsx')?'.tsx':'.ts'));
    }
    return require(name);
  };
  vm.runInThisContext('(function(require,module,exports){'+code+'\n})',{filename:file})(localRequire,module,module.exports);
  return module.exports;
}
const {WalletTransactionsWorkspace}=load('WalletTransactionsWorkspace.tsx');
const session={accessToken:'offline-mock-only',expiresAt:'2099-01-01T00:00:00.000Z',user:{id:'admin',tenantId:'tenant',environment:'TEST',roles:['ADMIN'],permissions:['admin:read']}};
const item={id:'transaction',tenantId:'tenant',environment:'TEST',walletAccountId:'account',type:'TRANSFER',status:'FAILED',assetCode:'USD',amount:'12.34567890123456789',referenceType:'WalletOperation',referenceId:'reference',idempotencyKey:'not-in-record-panel',journalIds:[],createdAt:'2026-10-01T00:00:00.000Z',updatedAt:'2026-10-01T00:00:00.000Z'};
const text = node=>JSON.stringify(node.toJSON());
const button=(node,label)=>node.root.findAllByType('button').find(x=>x.children.join('')===label);
async function mount(){let calls=0;const requests=[];const client=async req=>{calls++;requests.push({path:req.path,method:req.method});return JSON.stringify({items:[item],pagination:{total:1,limit:25,offset:0,hasMore:false}})};let node;await act(async()=>{node=create(React.createElement(WalletTransactionsWorkspace,{session,tenantId:'tenant',client,onUnauthorized:()=>{},now:()=>1790000000000}));});return {node,client,calls:()=>calls,requests};}
test('record open/close uses verified row without request and preserves list/filter/page',async()=>{const h=await mount();assert.equal(h.calls(),1);const before=text(h.node);await act(async()=>button(h.node,'查看记录').props.onClick());const panel=h.node.root.findByProps({'data-wallet-transaction-record':true});const content=JSON.stringify(panel.findAllByType('dd').map(c=>c.children.join('')));assert.match(text(h.node),/列表快照/);assert.match(text(h.node),/12.34567890123456789/);assert.doesNotMatch(content,/not-in-record-panel/);assert.equal(h.calls(),1);await act(async()=>button(h.node,'关闭记录').props.onClick());assert.equal(h.calls(),1);assert.equal(text(h.node),before);await act(async()=>h.node.unmount());});
test('filter change clears selection without carrying the prior record',async()=>{const h=await mount();await act(async()=>button(h.node,'查看记录').props.onClick());await act(async()=>h.node.root.findAllByType('input')[0].props.onChange({target:{value:'USD'}}));assert.equal(h.node.root.findAllByProps({'data-wallet-transaction-record':true}).length,0);assert.equal(h.requests.at(-1).method,'GET');assert.match(h.requests.at(-1).path,/assetCode=USD/);await act(async()=>h.node.unmount());});
test('session identity change cannot retain selected record',async()=>{const h=await mount();await act(async()=>button(h.node,'查看记录').props.onClick());await act(async()=>h.node.update(React.createElement(WalletTransactionsWorkspace,{session:{...session,accessToken:'new-offline-session'},tenantId:'tenant',client:h.client,onUnauthorized:()=>{},now:()=>1790000000000})));assert.equal(h.node.root.findAllByProps({'data-wallet-transaction-record':true}).length,0);await act(async()=>h.node.unmount());});
