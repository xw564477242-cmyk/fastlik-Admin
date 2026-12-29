// New candidate packaging checks only. Does not rerun business tests or call services.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = path.dirname(fileURLToPath(import.meta.url)), out = path.join(root, 'followup-build')
const report = JSON.parse(await fs.readFile(path.join(out, 'BUILD-RESULT.json'), 'utf8'))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const checks = []
const check = (name, run) => { run(); checks.push({ name, status: 'PASS' }) }
const names = ['admin-inline-public.mjs', 'admin-release-identity.mjs', 'admin-restored-read-routing.mjs', 'safe-preview-diagnostics.mjs', 'worker.js']
check('new five-module package has complete import graph', () => assert.equal(report.moduleFiles.length, 5))
assert.deepEqual((await fs.readdir(path.join(out, 'modules'))).sort(), names)
for (const file of report.moduleFiles) {
  const bytes = await fs.readFile(path.join(out, 'modules', file.path))
  assert.equal(sha(bytes), file.sha256); assert.equal(bytes.length, file.bytes)
  for (const [, relative] of bytes.toString().matchAll(/(?:from\s*|import\s*)['"](\.\/[^'"]+)['"]/g)) assert.ok(names.includes(relative.slice(2)))
}
checks.push({ name: 'all new module SHA/bytes and relative imports match', status: 'PASS' })
for (const file of report.unchangedModules) assert.deepEqual(await fs.readFile(path.join(out, 'modules', file)), await fs.readFile(path.join(root, 'build/modules', file)))
checks.push({ name: 'published Worker, routing and diagnostics bytes preserved', status: 'PASS' })
assert.deepEqual(Object.keys(report.publicAssets).filter(name => name.endsWith('.html')), ['/index.html'])
assert.ok(Object.keys(report.publicAssets).some(name => name.endsWith('.css')))
const { fetchInlineAsset } = await import(pathToFileURL(path.join(out, 'modules/admin-inline-public.mjs')))
let script = ''
for (const [asset, record] of Object.entries(report.publicAssets)) {
  const response = fetchInlineAsset(new Request('https://offline.invalid' + asset))
  assert.equal(response.status, 200)
  const bytes = new Uint8Array(await response.arrayBuffer())
  assert.equal(sha(bytes), record.sha256); assert.equal(bytes.length, record.bytes)
  assert.equal(response.headers.get('content-type'), record.mime)
  if (asset.endsWith('.js')) script += new TextDecoder().decode(bytes)
}
checks.push({ name: 'each inline public asset decodes to exact built SHA/bytes/MIME', status: 'PASS' })
const { adminReleaseIdentity } = await import(pathToFileURL(path.join(out, 'modules/admin-release-identity.mjs')))
assert.deepEqual(adminReleaseIdentity, report.identity)
for (const value of [report.identity.snapshot, report.identity.candidate, '查看 Operation ', '返回账户历史并重新读取', '现有客户历史合同不适用', '账户类型未核']) assert.ok(script.includes(value), value)
for (const value of ['customer:security:read', 'customer:profile:read', 'UserAccountSecurityReadPanel']) assert.ok(!script.includes(value))
assert.equal(report.publicInputs.VITE_FASTLINK_API_URL, '/api')
assert.equal(report.publicInputs.VITE_FASTLINK_ENVIRONMENT, 'TEST')
assert.equal(report.publicInputs.VITE_FASTLINK_PREVIEW_MODE, 'READ_ONLY')
assert.equal(report.envFilesLoaded, false); assert.equal(report.processPublicEnvironmentImported, false)
checks.push({ name: 'independent identity, new controls and fixed public inputs; paused features excluded', status: 'PASS' })
const result = { status: 'OFFLINE_NOT_PUBLISHED', checks, businessTestsRerun: false, platformQueries: 0, deployments: 0 }
await fs.writeFile(path.join(out, 'PACKAGE-CHECK-RESULT.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
console.log(JSON.stringify(result))
