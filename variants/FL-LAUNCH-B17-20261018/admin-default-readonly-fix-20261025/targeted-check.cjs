const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const local = createRequire('/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/fl-launch-b13/fastlik-Admin/package.json');
const ts = local('typescript');
const React = local('react');
const { act, create } = local('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const config = { previewReadOnly: true, environment: 'TEST' };
let calls = 0;
let pending;
class ApiError extends Error {
  constructor(status, requestPath, traceId, message) {
    super(message); Object.assign(this, { status, path: requestPath, traceId });
  }
}
const api = { ApiError, apiRequest: () => { calls++; return pending.promise; } };
const cache = new Map();
const compileDiagnostics = [];
function load(name) {
  if (cache.has(name)) return cache.get(name);
  if (process.argv.includes('--artifact')) {
    const file = path.join(__dirname, 'frontend/public/assets/index-b17-admin-readonly-20261025.js');
    const source = fs.readFileSync(file, 'utf8');
    const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    assert.equal(parsed.parseDiagnostics.length, 0);
    function extract(id, marker) {
      const found = [];
      function hasMarker(node) {
        if (ts.isStringLiteralLike(node) && node.text.includes(marker)) return true;
        let yes = false;
        ts.forEachChild(node, child => { if (hasMarker(child)) yes = true; });
        return yes;
      }
      function visit(node) {
        if (ts.isFunctionDeclaration(node) && node.name?.text === id && hasMarker(node)) found.push(node.getText(parsed));
        ts.forEachChild(node, visit);
      }
      visit(parsed); assert.equal(found.length, 1); return found[0];
    }
    const users = extract('Xt', '当前租户暂无可见用户');
    const workspace = extract('hn', 'FastLink 用户与客服工作台');
    const parser = extract('Yt', '用户响应无效');
    const fields = [];
    function fieldNode(node) {
      if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'N' && node.initializer?.getText(parsed).includes('firstName')) fields.push(node.initializer.getText(parsed));
      ts.forEachChild(node, fieldNode);
    }
    fieldNode(parsed); assert.equal(fields.length, 1);
    const N = vm.runInNewContext(`(${fields[0]})`, {}, { timeout: 1000 });
    const factory = vm.runInThisContext(`(function(y,C,S,j,Ut,N,mn){${parser}\n${users}\n${workspace}\nreturn {B10Users:Xt,B10Workspace:hn};})`);
    const exports = factory(React, local('react/jsx-runtime'), config, api.apiRequest, ApiError, N,
      () => React.createElement('section', { 'aria-label': 'existing-card-readonly' }, '卡查询'));
    cache.set('B10Users', { B10Users: exports.B10Users });
    cache.set('B10Workspace', { B10Workspace: exports.B10Workspace });
    return cache.get(name);
  }
  const file = path.join(__dirname, 'src', `${name}.tsx`);
  const source = fs.readFileSync(file, 'utf8');
  const compiled = ts.transpileModule(source, {
    fileName: file, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  compileDiagnostics.push(...(compiled.diagnostics || []).filter(x => x.category === ts.DiagnosticCategory.Error));
  const module = { exports: {} };
  const isolatedRequire = id => {
    if (id === './runtimeConfig') return { runtimeConfig: config };
    if (id === './productionApi') return api;
    if (id === './B10Users') return load('B10Users');
    if (id === './LaunchReadOnlyAdmin') return { LaunchReadOnlyAdmin: () => React.createElement('section', { 'aria-label': 'existing-card-readonly' }, '卡查询') };
    return local(id);
  };
  vm.runInThisContext(`(function(require,module,exports){${compiled.outputText}\n})`, { filename: file })(isolatedRequire, module, module.exports);
  cache.set(name, module.exports);
  return module.exports;
}
const { B10Users } = load('B10Users');
const { B10Workspace } = load('B10Workspace');
assert.equal(compileDiagnostics.length, 0, 'TSX syntax compilation');
const session = {
  accessToken: 'offline-noncredential-fixture', expiresAt: '2099-01-01T00:00:00Z',
  user: { id: 'synthetic_admin', tenantId: 'synthetic_tenant', environment: 'TEST', permissions: ['admin:read'] },
};
const props = { session, review: false, onLogout() {}, invalidateSession() {} };
const results = [];
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function text(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(text).join(' ');
  return text(node.children);
}
const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
async function check(name, fn) {
  if (process.argv.includes('--only-403') && !name.startsWith('HTTP403')) return;
  await fn(); results.push({ name, status: 'PASS' });
}
async function withUsers(fn) {
  calls = 0; pending = deferred(); let view;
  await act(async () => { view = create(React.createElement(B10Users, props)); });
  try { await fn(view); } finally { await act(async () => view.unmount()); }
}
(async () => {
  await check('Preview opens existing card workspace without calling users API', async () => {
    calls = 0; let view;
    await act(async () => { view = create(React.createElement(B10Workspace, props)); });
    assert.equal(view.root.findAllByProps({ 'aria-label': 'existing-card-readonly' }).length, 1);
    assert.equal(calls, 0);
    assert(!text(view.toJSON()).includes('当前租户暂无可见用户'));
    await act(async () => view.unmount());
  });
  await check('Non-preview retains the original users entry', async () => {
    config.previewReadOnly = false; calls = 0; pending = deferred(); let view;
    await act(async () => { view = create(React.createElement(B10Workspace, props)); });
    assert.equal(view.root.findAllByProps({ 'aria-label': 'existing-card-readonly' }).length, 0);
    assert.equal(calls, 1);
    await act(async () => view.unmount()); config.previewReadOnly = true;
  });
  await check('Loading is distinct from a successful empty result', () => withUsers(async view => {
    assert(text(view.toJSON()).includes('正在读取当前租户用户'));
    assert(!text(view.toJSON()).includes('当前租户暂无可见用户'));
    await act(async () => { pending.resolve(JSON.stringify({ records: [], truncated: false })); await flush(); });
    assert(text(view.toJSON()).includes('当前租户暂无可见用户'));
    assert.equal(view.root.findAllByProps({ role: 'alert' }).length, 0);
  }));
  await check('HTTP403 retains trace, reports restricted, and never claims empty users', () => withUsers(async view => {
    const trace = 'synthetic-trace-403';
    await act(async () => { pending.reject(new ApiError(403, '/admin/tenants/synthetic_tenant/users', trace, `Request unavailable · HTTP 403 · Trace ${trace}`)); await flush(); });
    const rendered = text(view.toJSON());
    assert(rendered.includes('此页面读取被拒绝（HTTP 403）'));
    assert(!rendered.includes('当前身份无权读取此页面'));
    assert(rendered.includes('HTTP 403') && rendered.includes(trace));
    assert(!rendered.includes('当前租户暂无可见用户'));
    assert.equal(view.root.findAllByType('table').length, 0);
    assert.equal(view.root.findAllByProps({ role: 'alert' }).length, 1);
  }));
  await check('Other failures remain errors without pretending to be empty', () => withUsers(async view => {
    await act(async () => { pending.reject(new ApiError(500, '/users', 'synthetic-trace-500', 'Request unavailable · HTTP 500 · Trace synthetic-trace-500')); await flush(); });
    const rendered = text(view.toJSON());
    assert(rendered.includes('HTTP 500'));
    assert(!rendered.includes('当前租户暂无可见用户'));
    assert(!rendered.includes('此页面读取被拒绝'));
    assert.equal(view.root.findAllByProps({ role: 'alert' }).length, 1);
  }));
  await check('Successful current-tenant rows remain visible', () => withUsers(async view => {
    const row = { userId: 'synthetic_user', tenantId: 'synthetic_tenant', environment: 'TEST', email: 'synthetic@example.invalid', firstName: 'Synthetic', lastName: 'User', kycStatus: 'PENDING', isActive: true, createdAt: '2026-10-25T00:00:00Z' };
    await act(async () => { pending.resolve(JSON.stringify({ records: [row], truncated: false })); await flush(); });
    assert(text(view.toJSON()).includes(row.email));
    assert(!text(view.toJSON()).includes('当前租户暂无可见用户'));
    assert.equal(view.root.findAllByType('table').length, 1);
  }));
  const artifact = process.argv.includes('--artifact');
  const result = { status: 'PASS', tests: results.length, results, compilation: artifact ? 'Actual patched JavaScript bundle syntax and extracted functions' : 'TSX syntax only', actualComponentsMounted: true, existingCardComponentStubbed: true, network: false, database: false, deployment: false };
  fs.writeFileSync(path.join(__dirname, artifact ? 'ARTIFACT-TARGETED-RESULT.json' : process.argv.includes('--only-403') ? 'WORDING-RESULT.json' : 'TARGETED-RESULT.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
