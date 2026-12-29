const fs=require('node:fs'),path=require('node:path'),mod=require('node:module');
const repo='/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/fl-launch-b13/fastlik-backend',live=path.join(__dirname,'backend-release/dist-preview/src'),ts=mod.createRequire(path.join(repo,'package.json'))('typescript');
function call(s,method,pattern){const ast=ts.createSourceFile('s.ts',s,ts.ScriptTarget.Latest,true);let hit;function walk(n,current){if(ts.isMethodDeclaration(n))current=n.name.getText(ast);if(current===method&&ts.isCallExpression(n)&&pattern(n.getText(ast),n.expression.getText(ast)))hit={start:n.getStart(ast),end:n.end,text:n.getText(ast)};ts.forEachChild(n,c=>walk(c,current));}walk(ast,'');if(!hit)throw Error('MISSING_EXACT_READ '+method);return hit;}
for(const [rel,method,model] of [['ledger/ledger.service','listAccounts','walletAccount'],['ledger/ledger.service','listJournals','journal']]){
 const p=path.join(repo,'src',rel+'.ts'),s=fs.readFileSync(p,'utf8'),current=fs.readFileSync(path.join(live,rel+'.js'),'utf8'),match=(_t,e)=>e==='this.prisma.'+model+'.findMany';
 const src=call(s,method,match),ref=call(current,method,match);fs.writeFileSync(p,s.slice(0,src.start)+ref.text+s.slice(src.end));
}
const p=path.join(repo,'src/settlement/settlement.service.ts');let s=fs.readFileSync(p,'utf8'),runtime=fs.readFileSync(path.join(live,'settlement/settlement.service.js'),'utf8');
for(const method of ['dashboard','liquidity']){
 const src=call(s,method,(_t,e)=>e==='this.prisma.treasuryPosition.findMany');
 const ref=call(runtime,method,(t,e)=>e==='this.prisma.$queryRaw'&&t.includes('public."TreasuryPosition"'));
 const typed=ref.text.replaceAll('client_1.Prisma','Prisma').replace('this.prisma.$queryRaw(', 'this.prisma.$queryRaw<Pick<Prisma.TreasuryPositionGetPayload<Record<string, never>>, "assetCode"|"availableBalance"|"authorizationHold"|"sponsorReserve"|"requiredReserve"|"pendingSettlement">[]>(');
 s=s.slice(0,src.start)+typed+s.slice(src.end);
}
fs.writeFileSync(p,s);console.log('INHERITED_LEDGER_AND_SETTLEMENT_READ_PROJECTIONS_PORTED_NO_NEW_ACL');
