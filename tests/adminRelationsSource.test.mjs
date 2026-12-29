import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {validateRelationsManifest,verifyCombinedSources} from '../scripts/admin-combined-source.mjs'
const root=path.resolve(new URL('..',import.meta.url).pathname)
const evidence=path.resolve(root,'../full-admin-completion-20261026/execution/combined-continuation-20261027/diagnosis-recovery/admin-inline-final/readiness-final/wallet-transaction-record-20261029')
const base=await fs.readFile(path.join(root,'ci/admin-preview-b17/APPROVED-SOURCE-SHA256SUMS'),'utf8')
const candidate=await fs.readFile(path.join(evidence,'RELATIONS-SOURCE-SHA256SUMS'),'utf8')
test('exact 21 source successor bytes bound; arbitrary paths, hashes and omissions refused',async()=>{const binding=validateRelationsManifest(base,candidate);assert.equal(binding.entries.length,21);await verifyCombinedSources(binding,name=>fs.readFile(path.join(root,name)));for(const altered of [candidate.replace('src/RiskReadWorkspace.tsx','src/Other.tsx'),candidate+'\n',candidate.replace(/[a-f0-9]{64}/,'0'.repeat(64)),candidate.split('\n').slice(1).join('\n')])assert.throws(()=>validateRelationsManifest(base,altered));await assert.rejects(verifyCombinedSources(binding,async name=>name==='src/RiskReadWorkspace.tsx'?Buffer.from('changed'):fs.readFile(path.join(root,name))),/CONTENT_DRIFT/);assert.throws(()=>validateRelationsManifest(base+'\n',candidate),/BASELINE_DRIFT/)})
