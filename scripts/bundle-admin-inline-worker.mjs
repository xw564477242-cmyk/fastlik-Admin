import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

// Offline packaging of the accepted public modules; no UI rebuild or cloud calls.
const args = process.argv.slice(2)
if (args.length !== 6 || args[0] !== '--modules' || args[2] !== '--dependencies' || args[4] !== '--out') throw Error('EXPLICIT_PATHS_REQUIRED')
const source = await fs.realpath(args[1]), deps = await fs.realpath(args[3]), out = path.resolve(args[5])
const names = ['admin-inline-public.mjs', 'admin-release-identity.mjs', 'admin-restored-read-routing.mjs', 'safe-preview-diagnostics.mjs', 'worker.js'].sort()
if (JSON.stringify((await fs.readdir(source)).sort()) !== JSON.stringify(names)) throw Error('EXACT_FIVE_MODULES_REQUIRED')
const sha = value => createHash('sha256').update(value).digest('hex')
const before = Object.fromEntries(await Promise.all(names.map(async name => [name, sha(await fs.readFile(path.join(source, name)))])))
const pkg = JSON.parse(await fs.readFile(path.join(deps, 'rolldown/package.json'), 'utf8'))
if (pkg.version !== '1.1.5') throw Error('LOCKED_BUNDLER_REQUIRED')
const { rolldown } = await import(pathToFileURL(path.join(deps, 'rolldown/dist/index.mjs')))
const build = await rolldown({ input: path.join(source, 'worker.js'), platform: 'browser', treeshake: false,
  onLog(level, log) { if (level === 'warn' || level === 'error') throw Error(`BUNDLE_${log.code || level}`) } })
let chunk
try {
  const result = await build.generate({ format: 'esm', codeSplitting: false, sourcemap: false, minify: false })
  if (result.output.length !== 1 || result.output[0].type !== 'chunk') throw Error('SINGLE_ENTRY_REQUIRED')
  chunk = result.output[0]
  if (chunk.imports.length || chunk.dynamicImports.length || JSON.stringify(chunk.exports) !== '["default"]') throw Error('EXTERNAL_IMPORT_OR_EXPORT_DRIFT')
  if (JSON.stringify(Object.keys(chunk.modules).sort()) !== JSON.stringify(names.map(name => path.join(source, name)).sort())) throw Error('MODULE_GRAPH_DRIFT')
} finally { await build.close() }
const inline = await fs.readFile(path.join(source, 'admin-inline-public.mjs'), 'utf8')
const match = /const records = Object\.freeze\((\{[^\n]+\})\);/.exec(inline)
if (!match) throw Error('ASSET_RECORDS_REQUIRED')
const records = JSON.parse(match[1]), assets = []
for (const [pathname, record] of Object.entries(records)) {
  const bytes = Buffer.from(record.base64, 'base64')
  if (bytes.length !== record.bytes || sha(bytes) !== record.sha256 || !chunk.code.includes(record.base64) || !chunk.code.includes(record.mime)) throw Error('ASSET_BYTE_OR_MIME_DRIFT')
  assets.push({ pathname, bytes: bytes.length, sha256: record.sha256, mime: record.mime })
}
if (assets.length !== 3) throw Error('THREE_ASSETS_REQUIRED')
const markers = ['previewAccess', 'windowResponse', 'previewRequestAllowed', 'restoredAdminReadAllowed', 'previewProxyHeaders', 'FASTLINK_PREVIEW_DEPLOYMENT_PROFILE', 'cf-access-jwt-assertion', 'B17_PAID_STOP_UTC', 'B17_RETENTION_UNTIL_UTC']
if (markers.some(marker => !chunk.code.includes(marker))) throw Error('GUARD_MARKER_DRIFT')
const { adminReleaseIdentity: identity } = await import(pathToFileURL(path.join(source, 'admin-release-identity.mjs')))
if (![identity.buildSha, identity.snapshot, identity.candidate].every(value => chunk.code.includes(value))) throw Error('IDENTITY_DRIFT')
// Load only the derived server entry. Missing binding must fail closed before fetch.
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64'))
if (typeof worker?.fetch !== 'function') throw Error('DEFAULT_FETCH_REQUIRED')
const response = await worker.fetch(new Request('https://fastlink-admin-preview-b13.adhesive-snowshoe.workers.dev/healthz'), {})
if (response.status !== 503 || await response.text() !== 'Preview unavailable') throw Error('FAIL_CLOSED_DRIFT')
for (const name of names) if (sha(await fs.readFile(path.join(source, name))) !== before[name]) throw Error('SOURCE_MUTATED')
await fs.mkdir(out, { mode: 0o700 })
await fs.writeFile(path.join(out, 'worker.js'), chunk.code, { flag: 'wx', mode: 0o600 })
const report = { status: 'OFFLINE_SINGLE_ENTRY_PASS', bundler: 'rolldown@1.1.5', sourceModules: before,
  workerSha256: sha(chunk.code), workerBytes: Buffer.byteLength(chunk.code), identity, assets,
  checks: { exactFiveModuleGraph: true, externalImports: 0, defaultFetch: true, assetBytesAndMime: true, guardMarkers: true, missingBindingFailClosed: true, originalSourcesUnchanged: true },
  uiRebuild: false, cloudOperations: 0 }
await fs.writeFile(path.join(out, 'BUILD-RESULT.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
console.log(JSON.stringify({ status: report.status, workerSha256: report.workerSha256, workerBytes: report.workerBytes, assets: assets.length }))
