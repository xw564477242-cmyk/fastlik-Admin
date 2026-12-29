import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const deps = process.env.FASTLINK_TEST_DEPENDENCIES
if (!deps || !path.isAbsolute(deps)) throw Error('EXPLICIT_ISOLATED_DEPENDENCIES_REQUIRED')
const require = createRequire(path.join(deps, '../package.json')), ts = require('typescript')
const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src'), cache = new Map()
function load(file) {
  const full = path.join(src, file)
  if (cache.has(full)) return cache.get(full)
  const output = ts.transpileModule(fs.readFileSync(full, 'utf8'), { fileName: full, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const module = { exports: {} }; cache.set(full, module.exports)
  const local = name => { if (!name.startsWith('.')) throw Error('UNEXPECTED_EXTERNAL_IMPORT'); return load(path.join(path.dirname(file), name) + '.ts') }
  vm.runInThisContext('(function(exports,require){' + output + '\n})')(module.exports, local)
  return module.exports
}
const { launchAdminRequestAllowed: launch } = load('launchReadOnlyContract.ts')
const { previewBrowserRequestAllowed: preview } = load('launch/preview-readonly-policy.ts')
const { serverRequestAllowed: server } = load('launch/b10-policy.ts')

test('both exact health GETs pass all existing browser and server layers', () => {
  for (const route of ['/health', '/health/readiness']) {
    assert.equal(launch(route), true)
    assert.equal(launch(route, 'GET'), true)
    assert.equal(preview(route, 'GET'), true)
    assert.equal(server('/api' + route, 'GET'), true)
  }
})
test('health writes, additional query, encoded and path variants remain denied', () => {
  for (const route of ['/health', '/health/readiness']) {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'get']) assert.equal(launch(route, method), false)
    for (const suffix of ['?', '?tenantId=other', '#fragment', '/', '/extra', ';x']) assert.equal(launch(route + suffix, 'GET'), false)
  }
  for (const route of ['/api/health', '/healthz', '//health', '/he%61lth', '/health/%72eadiness', '/health/../health', '/health\\readiness', 'https://example.invalid/health']) assert.equal(launch(route, 'GET'), false)
})
test('existing admin route decisions and unsupported business writes remain unchanged', () => {
  const { adminRequestAllowed: existing } = load('launch/b10-policy.ts')
  for (const [route, method] of [['/admin/auth/me', 'GET'], ['/admin/auth/login', 'POST'], ['/admin/tenants/tenant_A/management/roles?environment=TEST&limit=10&offset=0', 'GET'], ['/admin/tenants/tenant_A/management/roles', 'POST'], ['/v1/cards', 'POST']]) assert.equal(launch(route, method), existing(route, method))
})
