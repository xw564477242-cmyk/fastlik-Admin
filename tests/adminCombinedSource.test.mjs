import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { HISTORICAL_BASE_HEAD, ADMIN_APP_BASE_SHA256, ADMIN_APP_CANDIDATE_SHA256, validateCombinedManifest, verifyCombinedSources } from '../scripts/admin-combined-source.mjs'

const source = path.resolve(new URL('..', import.meta.url).pathname)
const evidence = path.resolve(source, '../full-admin-completion-20261026/execution/combined-continuation-20261027/diagnosis-recovery/admin-inline-final/readiness-final/wallet-transaction-record-20261029')
const base = await fs.readFile(path.join(source, 'ci/admin-preview-b17/APPROVED-SOURCE-SHA256SUMS'), 'utf8')
const combined = await fs.readFile(path.join(evidence, 'COMBINED-SOURCE-SHA256SUMS'), 'utf8')
const sha = value => createHash('sha256').update(value).digest('hex')

test('exact existing AdminApp before→after and all 19 current source contents are bound', async () => {
  const archived = await fs.readFile(path.resolve(source, '../full-admin-completion-20261026/execution/dependency-fix-20261027/project/src/AdminApp.tsx'))
  assert.equal(sha(archived), ADMIN_APP_BASE_SHA256)
  assert.equal(sha(await fs.readFile(path.join(source, 'src/AdminApp.tsx'))), ADMIN_APP_CANDIDATE_SHA256)
  const binding = validateCombinedManifest(base, combined)
  assert.equal(binding.entries.length, 19)
  assert.equal(binding.sourceSnapshot, '4cf70e52acedfa333da0b1cf3bcba4ab6e592b92bdccd00d6510a387630f52ff')
  assert.equal(binding.historicalBaseHead, HISTORICAL_BASE_HEAD)
  assert.equal(binding.baseHeadKind, 'HISTORICAL_BASE_NOT_CANDIDATE_COMMIT')
  await verifyCombinedSources(binding, name => fs.readFile(path.join(source, name)))
})

test('baseline edits and arbitrary candidate paths/order/additions cannot authorize source', () => {
  assert.throws(() => validateCombinedManifest(base + '\n', combined), /BASELINE_DRIFT/)
  const firstLine = combined.split('\n')[0]
  for (const altered of [
    combined.replace('src/TenantDirectory.tsx', 'src/Other.tsx'),
    combined.replace('src/TenantDirectory.tsx', '../src/TenantDirectory.tsx'),
    combined + firstLine + '\n',
    combined.split('\n').slice(1).join('\n'),
    combined.replace('src/launchReadOnlyContract.ts', 'src/WalletTransactionsWorkspace.tsx'),
  ]) assert.throws(() => validateCombinedManifest(base, altered), /EXACT_19_FILE/)
})

test('old AdminApp or changed health/transaction/directory hashes cannot use this manifest', () => {
  for (const hash of [ADMIN_APP_CANDIDATE_SHA256,
    'e1b8e6ea1448aa042fc91cc520bf5e12998655ab6d9acfd707822ce6aaf9a5cc',
    'd455f141c8cbba2eb1b347eaf73baf375590c8755edb741519dcf8b5025e4c04',
    '41bdc37aac2fe2a6bce10191b95edc3a754cb1ff155519e4c243fb26ebb85bd8',
  ]) assert.throws(() => validateCombinedManifest(base, combined.replace(hash, ADMIN_APP_BASE_SHA256)), /EXACT_19_FILE/)
})

test('correct manifest cannot conceal changed file bytes', async () => {
  const binding = validateCombinedManifest(base, combined)
  await assert.rejects(verifyCombinedSources(binding, async name => {
    const bytes = await fs.readFile(path.join(source, name))
    return name === 'src/AdminApp.tsx' ? Buffer.concat([bytes, Buffer.from('\n')]) : bytes
  }), /COMBINED_SOURCE_CONTENT_DRIFT:src\/AdminApp.tsx/)
})
