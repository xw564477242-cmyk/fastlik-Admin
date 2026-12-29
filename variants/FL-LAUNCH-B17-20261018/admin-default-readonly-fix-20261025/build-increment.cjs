const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const local = createRequire('/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/fl-launch-b13/fastlik-Admin/package.json');
const ts = local('typescript');
const root = path.resolve(__dirname, '..');
const base = path.join(root, 'offline-recovery-20261021/packages/admin/frontend');
const target = path.join(__dirname, 'frontend');
assert(!fs.existsSync(target), 'Do not overwrite an existing candidate');
const bundleName = 'index-b17-access-17c2d18d45f9.js';
const sourcePath = path.join(base, 'public/assets', bundleName);
const original = fs.readFileSync(sourcePath, 'utf8');
function functions(source, name, marker) {
  const parsed = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  assert.equal(parsed.parseDiagnostics.length, 0);
  const found = [];
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name && (!marker || node.getText(parsed).includes(marker))) {
      found.push({ start: node.getStart(parsed), end: node.end, text: node.getText(parsed) });
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed); assert.equal(found.length, 1, `exactly one ${name}`); return found[0];
}
function compile(name, publishedName, aliases) {
  const source = fs.readFileSync(path.join(__dirname, 'src', `${name}.tsx`), 'utf8');
  const compiled = ts.transpileModule(source, { fileName: `${name}.tsx`, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  assert.equal((compiled.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
  let text = functions(compiled.outputText, name).text;
  text = text.replace(`function ${name}(`, `function ${publishedName}(`);
  for (const [from, to] of Object.entries(aliases)) text = text.replaceAll(from, to);
  assert(!/\b(?:jsx_runtime_1|react_1|runtimeConfig_1|productionApi_1|B10Users_1|LaunchReadOnlyAdmin_1)\b/.test(text));
  functions(text, publishedName);
  return text;
}
const aliases = { 'jsx_runtime_1': 'C', 'react_1.useState': 'y.useState', 'react_1.useEffect': 'y.useEffect', 'runtimeConfig_1.runtimeConfig': 'S' };
const updates = [
  { original: functions(original, 'Xt', '当前租户暂无可见用户'), replacement: compile('B10Users', 'Xt', { ...aliases, 'productionApi_1.apiRequest': 'j', 'productionApi_1.ApiError': 'Ut', 'parseUser(': 'Yt(' }) },
  { original: functions(original, 'hn', 'FastLink 用户与客服工作台'), replacement: compile('B10Workspace', 'hn', { ...aliases, 'B10Users_1.B10Users': 'Xt', 'LaunchReadOnlyAdmin_1.LaunchReadOnlyAdmin': 'mn' }) },
];
let changed = original;
for (const update of [...updates].sort((a, b) => b.original.start - a.original.start)) {
  changed = changed.slice(0, update.original.start) + update.replacement + changed.slice(update.original.end);
}
const normalizedOriginal = updates.reduce((s, x) => s.replace(x.original.text, `/* ${x.original.start} */`), original);
const normalizedNew = updates.reduce((s, x) => s.replace(x.replacement, `/* ${x.original.start} */`), changed);
assert.equal(normalizedNew, normalizedOriginal, 'All bytes outside the two compiled component functions remain unchanged');
const parsed = ts.createSourceFile('increment.js', changed, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
assert.equal(parsed.parseDiagnostics.length, 0);
fs.mkdirSync(target, { recursive: true });
for (const f of ['worker.js', 'safe-preview-diagnostics.mjs']) fs.copyFileSync(path.join(base, f), path.join(target, f));
fs.cpSync(path.join(base, 'public'), path.join(target, 'public'), { recursive: true });
const newName = 'index-b17-admin-readonly-20261025.js';
fs.writeFileSync(path.join(target, 'public/assets', newName), changed, { flag: 'wx' });
const htmlPath = path.join(target, 'public/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
assert.equal(html.split(bundleName).length, 2);
fs.writeFileSync(htmlPath, html.replace(bundleName, newName));
const config = JSON.parse(fs.readFileSync(path.join(root, 'owner-view-continuation-20261023/run/admin-owner-view.wrangler.json'), 'utf8'));
assert.equal(config.account_id, '00000000000000000000000000000000');
assert.equal(config.name, 'fastlink-admin-preview-b13');
delete config.vars;
config.main = './frontend/worker.js';
config.assets.directory = './frontend/public';
fs.writeFileSync(path.join(__dirname, 'wrangler.json'), JSON.stringify(config, null, 2) + '\n', { flag: 'wx' });
const result = {
  status: 'OFFLINE_INCREMENT_READY_NOT_DEPLOYED',
  baseBundle: bundleName, newBundle: newName,
  changedComponentFunctions: ['B10Workspace/hn', 'B10Users/Xt'],
  allOtherBundleBytesUnchanged: true, workerAndDiagnosticsUnchanged: true,
  oldAssetsRetained: true, stylesAndRuntimeConfigUnchanged: true,
  varsOmittedMustUseKeepVars: true, noSecretFileReadOrInjection: true,
  scope: 'Same Admin preview only; no backend/permission/password/lease changes',
};
fs.writeFileSync(path.join(__dirname, 'BUILD-RESULT.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
