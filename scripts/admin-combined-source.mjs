import { createHash } from 'node:crypto'

export const HISTORICAL_BASE_HEAD = 'bf72fcc33962576049ae077e80286a06b9f46fb5'
export const BASE_MANIFEST_SHA256 = '16a97d5ee1380ace9901e06c1e4607b46ca26971b2344aacd8f2612c813464d1'
export const ADMIN_APP_BASE_SHA256 = 'dd0b2749b0c6fda4d70f70d50f6eb6eb3839113a5602b4cfb97d49aafc4b2518'
export const ADMIN_APP_CANDIDATE_SHA256 = 'a6768bc623ed962fe444d6841d6f9b35751c44bcc33ffa5777c56980a4b83056'
const extra = [
  'e1b8e6ea1448aa042fc91cc520bf5e12998655ab6d9acfd707822ce6aaf9a5cc  src/launchReadOnlyContract.ts',
  'd455f141c8cbba2eb1b347eaf73baf375590c8755edb741519dcf8b5025e4c04  src/WalletTransactionsWorkspace.tsx',
  '41bdc37aac2fe2a6bce10191b95edc3a754cb1ff155519e4c243fb26ebb85bd8  src/TenantDirectory.tsx',
]
const sha = value => createHash('sha256').update(value).digest('hex')

export function validateCombinedManifest(base, candidate) {
  if (sha(base) !== BASE_MANIFEST_SHA256) throw Error('ORIGINAL_16_BASELINE_DRIFT')
  const before = `${ADMIN_APP_BASE_SHA256}  src/AdminApp.tsx`
  if (base.split(before).length !== 2 || base.trimEnd().split('\n').length !== 16) throw Error('EXACT_ADMIN_APP_BASE_REQUIRED')
  const expected = base.replace(before, `${ADMIN_APP_CANDIDATE_SHA256}  src/AdminApp.tsx`) + extra.join('\n') + '\n'
  if (candidate !== expected) throw Error('EXACT_19_FILE_COMBINED_MANIFEST_REQUIRED')
  return Object.freeze({
    historicalBaseHead: HISTORICAL_BASE_HEAD,
    baseHeadKind: 'HISTORICAL_BASE_NOT_CANDIDATE_COMMIT',
    baselineManifestSHA256: BASE_MANIFEST_SHA256,
    sourceSnapshot: sha(candidate),
    entries: Object.freeze(candidate.trimEnd().split('\n').map(line => {
      const [hash, relativePath] = line.split('  ')
      return Object.freeze({ sha256: hash, relativePath })
    })),
  })
}

export async function verifyCombinedSources(binding, readSource) {
  for (const entry of binding.entries) {
    if (sha(await readSource(entry.relativePath)) !== entry.sha256) throw Error('COMBINED_SOURCE_CONTENT_DRIFT:' + entry.relativePath)
  }
}

// Exact successor source set for the two read relations; original 16/19 bindings retained.
const relationsExpected = "4d381eebbbd08abf155ed5b1e9aea6137135781002fec17f1da5a7b104ac563a  src/AdminApp.tsx\n3da39da5893ecae5a81e421f3eef2666bd44f9f23f2e67c04ad74a1ae19c1e4e  src/AdminKycPanel.tsx\n8331e74749b29c083623a98ddcd67830c28e3a6a7506876ec62d17ac4b297b71  src/AdminWritePanels.tsx\n5807834a18632882fe50b3dfa993a723fd435f0a999d0f2581eb21f45a376e3a  src/DigitalAssetFundsWorkspace.tsx\nfaa6f9632d1d61f618e292c0c011644b4c4740c9f1cb0961dc527ee2746545db  src/FullAdminReadWorkspace.tsx\n066e69af5094fac766de46df2e7005198a8ee544814a4f33554bc51b7df2e3d2  src/LedgerWorkspace.tsx\n8fe6020c74832fe103570d08a68ab044d108ed87ebb7ddc129dbf746dcda98a8  src/ManagementCatalogWorkspace.tsx\n3c8b5cacbb8e56f412671a0d486d6abdcaac14a1c97fae20183507671464684e  src/SupportCasePanel.tsx\nba6ad0c44796d50b47666750f86c1f16e4e8328c8b4f1706276323a795eb2c20  src/SupportReadWorkspace.tsx\nd2968b3a61f83d07109fe60fb96ad8617dcd929c0ab7dffc443987bded2ccb0a  src/WalletAccountHistoryWorkspace.tsx\n5e93019827668beb1499162d9040a8c3e4ff6619dea0a839a2ee14efeefffd17  src/adminRoutes.ts\nff77ef78ca0a7ffcf41b2d0c4b3657d04d029313f47a37ca3c5853bd84ccc972  src/launch/admin-restored-read-routing.ts\n14352da3da805934a9f51c8407f594242720f3f3b6bdf909ec98627f412720e1  src/launch/b10-policy.ts\n273dea3124f168fc5575e5c8fb8fa177a01c81bfa56260e94d5c8b37d036f24a  src/launch/preview-readonly-policy.ts\n20e420aaaa1c0b7f8f443aea6723a3f291f5bf1c82e5cba900d2b45425696d70  src/productionApi.ts\n46b6c17e03b4eca327e869d9618db7d6341cc01cdf70f894f9b4e72dbe4a9dcb  src/walletAssetSummaryContract.ts\ne1b8e6ea1448aa042fc91cc520bf5e12998655ab6d9acfd707822ce6aaf9a5cc  src/launchReadOnlyContract.ts\n30d8deac9411be6553d783d8ed73f3cdd8ae8b2e725a6504ffa6d432de69ff44  src/WalletTransactionsWorkspace.tsx\n41bdc37aac2fe2a6bce10191b95edc3a754cb1ff155519e4c243fb26ebb85bd8  src/TenantDirectory.tsx\ne8d0c8b7da5aeb6f055cc8863a45b29e5309f73664341a463a4e82a9b005a2d2  src/RiskReadWorkspace.tsx\n17e7d8729d416d499cee2171afc740683dbb486eb34c215bb9b8c19a0c8086e2  src/riskReadContract.ts\n"
export function validateRelationsManifest(base, candidate) {
  if (sha(base) !== BASE_MANIFEST_SHA256) throw Error('ORIGINAL_16_BASELINE_DRIFT')
  if (candidate !== relationsExpected) throw Error('EXACT_21_FILE_RELATIONS_MANIFEST_REQUIRED')
  return Object.freeze({ historicalBaseHead: HISTORICAL_BASE_HEAD, baseHeadKind: 'HISTORICAL_BASE_NOT_CANDIDATE_COMMIT', baselineManifestSHA256: BASE_MANIFEST_SHA256, sourceSnapshot: sha(candidate), entries: Object.freeze(candidate.trimEnd().split('\n').map(line => { const [hash, relativePath] = line.split('  '); return Object.freeze({ sha256: hash, relativePath }) })) })
}
