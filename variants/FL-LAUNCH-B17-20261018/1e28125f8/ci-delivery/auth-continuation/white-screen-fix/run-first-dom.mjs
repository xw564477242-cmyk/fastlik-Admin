import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {mountGeneratedEntry} from "file:///__FASTLINK_LOCAL_ONLY__/.codex/worktrees/35cc/fastlink-prime-wallet-dev-release/deliveries/FL-LAUNCH-B17-20261018/admin-default-readonly-fix-20261025/full-admin-completion-20261026/execution/combined-continuation-20261027/diagnosis-recovery/admin-inline-final/readiness-final/wallet-transaction-record-20261029/revenue-read-package/ci-delivery/worktree/scripts/admin-startup-dom-fixture.mjs"
const root=process.argv[2]
const build=JSON.parse(await readFile(path.join(root,'BUILD-RESULT.json'),'utf8'))
const jsPath=Object.keys(build.publicAssets).find(x=>x.endsWith('.js'))
const result=await mountGeneratedEntry(await readFile(path.join(root,'public',jsPath),'utf8'),{
 environment:'TEST',apiUrl:'/api',buildSha:build.publicInput.VITE_FASTLINK_BUILD_SHA})
console.log(JSON.stringify(result,null,2))
