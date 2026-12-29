// Offline build of the reviewed six-file increment. No publication or platform calls.
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
const root = path.dirname(fileURLToPath(import.meta.url))
const source = path.join(root, 'followup-source'), out = path.join(root, 'followup-build')
const base = JSON.parse(await fs.readFile(path.join(root, 'BUILD-RESULT.json'), 'utf8'))
const approved = JSON.parse(await fs.readFile(path.join(root, 'FOLLOWUP-SOURCE-DELIVERY.json'), 'utf8'))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
if (process.versions.node !== '22.22.1') throw Error('FIXED_NODE_REQUIRED')
if (approved.patchSha256 !== 'ed0bdada32f60cdba282215775b75f42e5878ff54123a40e47d09bfd38363c98') throw Error('REVIEWED_INCREMENT_REQUIRED')
const dependencies = await fs.realpath(path.join(source, 'node_modules'))
const viteVersion = JSON.parse(await fs.readFile(path.join(dependencies, 'vite/package.json'), 'utf8')).version
if (viteVersion !== '8.1.6') throw Error('FIXED_VITE_REQUIRED')
const sourceFiles = []
async function walk(dir, relative = 'src') {
  for (const entry of (await fs.readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = path.posix.join(relative, entry.name), file = path.join(dir, entry.name)
    if (entry.isDirectory()) await walk(file, rel)
    else if (entry.isFile()) {
      const bytes = await fs.readFile(file)
      sourceFiles.push({ path: rel, sha256: sha(bytes), bytes: bytes.length })
    } else throw Error('SOURCE_LINK_OR_DEVICE_REFUSED')
  }
}
await walk(path.join(source, 'src'))
const index = await fs.readFile(path.join(source, 'index.html'))
sourceFiles.push({ path: 'index.html', sha256: sha(index), bytes: index.length })
sourceFiles.sort((a, b) => a.path.localeCompare(b.path))
const allowedSourceChanges = approved.files.filter(file => file.path.startsWith('src/')).map(file => file.path).sort()
const actualSourceChanges = sourceFiles.filter(file => base.sourceFiles.find(old => old.path === file.path)?.sha256 !== file.sha256).map(file => file.path).sort()
if (JSON.stringify(actualSourceChanges) !== JSON.stringify(allowedSourceChanges)) throw Error('UNREVIEWED_SOURCE_INCREMENT')
for (const old of base.sourceFiles) if (!sourceFiles.some(file => file.path === old.path)) throw Error('BASE_SOURCE_REMOVED')
for (const file of approved.files) {
  const bytes = await fs.readFile(path.join(source, file.path))
  if (sha(bytes) !== file.sha256 || bytes.length !== file.bytes) throw Error('REVIEWED_FILE_MISMATCH')
}
const buildInputs = []
for (const relative of ['package.json', 'package-lock.json', 'tsconfig.app.json', 'tsconfig.node.json']) {
  const bytes = await fs.readFile(path.join(source, relative))
  if (!bytes.equals(await fs.readFile(path.join(root, 'source', relative)))) throw Error('LOCK_OR_BUILD_CONFIG_DRIFT')
  buildInputs.push({ path: relative, sha256: sha(bytes), bytes: bytes.length })
}
if (sourceFiles.some(file => /UserAccountSecurityReadPanel|adminUserSecurityContract/.test(file.path))) throw Error('PAUSED_FEATURE_PRESENT')
const fullAdmin = await fs.readFile(path.join(source, 'src/FullAdminReadWorkspace.tsx'), 'utf8')
if (fullAdmin.includes('UserAccountSecurityReadPanel')) throw Error('PAUSED_FEATURE_WIRED')
const identity = {
  buildSha: base.identity.buildSha,
  baseHeadKind: 'HISTORICAL_BUSINESS_BASE_WITH_REVIEWED_UNCOMMITTED_FOLLOWUP',
  snapshot: sha(JSON.stringify({ sourceFiles, buildInputs })),
  candidate: 'FL-LAUNCH-B17-20261031-account-operation-followup',
}
const publicInputs = {
  VITE_FASTLINK_API_URL: '/api', VITE_FASTLINK_ENVIRONMENT: 'TEST', VITE_FASTLINK_PREVIEW_MODE: 'READ_ONLY',
  VITE_FASTLINK_BUILD_SHA: identity.buildSha, VITE_FASTLINK_CANDIDATE_ID: identity.candidate,
  VITE_FASTLINK_SOURCE_SNAPSHOT: identity.snapshot,
}
await fs.mkdir(out, { mode: 0o700 }) // Existing output is a stop condition; never erase an old build.
const checked = spawnSync(process.execPath, [path.join(dependencies, 'typescript/bin/tsc'), '--project', 'tsconfig.app.json', '--noEmit'], { cwd: source, encoding: 'utf8', env: { PATH: process.env.PATH } })
await fs.writeFile(path.join(out, 'typecheck.log'), (checked.stdout ?? '') + (checked.stderr ?? ''), { flag: 'wx', mode: 0o600 })
if (checked.status !== 0) throw Error('NEW_SOURCE_TYPECHECK_FAILED')
const { build } = await import(pathToFileURL(path.join(dependencies, 'vite/dist/node/index.js')))
const react = (await import(pathToFileURL(path.join(dependencies, '@vitejs/plugin-react/dist/index.js')))).default
const helper = path.join(base.maintained, 'scripts/admin-inline-assets.mjs')
const { createInlineAssetModule } = await import(pathToFileURL(helper))
await build({
  root: source, configFile: false, envDir: false, envPrefix: [], publicDir: false,
  cacheDir: path.join(out, 'cache'), base: '/', plugins: [react()],
  define: Object.fromEntries(Object.entries(publicInputs).map(([key, value]) => ['import.meta.env.' + key, JSON.stringify(value)])),
  build: { outDir: path.join(out, 'public'), emptyOutDir: false, sourcemap: false, manifest: false },
})
const inline = await createInlineAssetModule(path.join(out, 'public'))
const modules = path.join(out, 'modules')
await fs.mkdir(modules, { mode: 0o700 })
const unchangedModules = ['worker.js', 'safe-preview-diagnostics.mjs', 'admin-restored-read-routing.mjs']
for (const name of unchangedModules) await fs.copyFile(path.join(root, 'build/modules', name), path.join(modules, name), fs.constants.COPYFILE_EXCL)
await fs.writeFile(path.join(modules, 'admin-inline-public.mjs'), inline.source, { flag: 'wx', mode: 0o600 })
await fs.writeFile(path.join(modules, 'admin-release-identity.mjs'), 'export const adminReleaseIdentity=Object.freeze(' + JSON.stringify(identity) + ');\n', { flag: 'wx', mode: 0o600 })
const moduleFiles = []
for (const name of (await fs.readdir(modules)).sort()) {
  const bytes = await fs.readFile(path.join(modules, name))
  moduleFiles.push({ path: name, sha256: sha(bytes), bytes: bytes.length })
}
const report = {
  status: 'OFFLINE_NOT_PUBLISHED', source, out, identity, publicInputs,
  base: { businessBase: identity.buildSha, sourceSnapshot: base.identity.snapshot, transportCommit: '8ecbd59dfa5a42407945782bf52e4e226c496491', publishedVersion: 'c999ab8d-39f7-52b0-89c7-112c1481d8a7' },
  reviewedPatchSha256: approved.patchSha256, reviewedFiles: approved.files, sourceFiles, buildInputs, moduleFiles,
  tools: { node: process.versions.node, vite: viteVersion, inlineHelperSha256: sha(await fs.readFile(helper)) },
  typecheck: 'PASS', build: 'PASS', publicAssets: inline.manifest, unchangedModules,
  envFilesLoaded: false, processPublicEnvironmentImported: false, pausedFeaturesIncluded: false,
  dependencyInstalls: 0, networkCalls: 0, sqlCalls: 0, serverListeners: 0, gitWrites: 0, platformCalls: 0, deployments: 0,
}
await fs.writeFile(path.join(out, 'BUILD-RESULT.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
console.log(JSON.stringify({ status: report.status, identity, moduleFiles, typecheck: report.typecheck, build: report.build }))
