// Render only; never loads an SQL engine or a native database connector.
import fs from 'node:fs'
import path from 'node:path'
import { root, makePlan } from './plan.mjs'
import { renderApply, renderReadback } from './sql-render.mjs'
if (fs.existsSync(path.join(root,'SEAL.json'))) throw Error('SEALED_ARTIFACTS_MUST_NOT_BE_REBUILT')
const refresh=process.argv[2]==='--refresh-unsealed'
for (const [name,content] of [['PLAN.json',JSON.stringify(makePlan(),null,2)+'\n'],['APPLY.sql',renderApply()],['READBACK.sql',renderReadback()+'\n']]) {
 fs.writeFileSync(path.join(root,name),content,{flag:refresh?'w':'wx',mode:0o600})
}
console.log(JSON.stringify({status:'OFFLINE_RENDERED_NO_SQL_EXECUTION',counts:makePlan().counts,output:['PLAN.json','APPLY.sql','READBACK.sql']}))
