// Source backport only. Never connects, starts resources, or patches compiled artifacts.
const fs=require('node:fs'),path=require('node:path'),mod=require('node:module'),crypto=require('node:crypto');
const repo='/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/fl-launch-b13/fastlik-backend';
const root=__dirname, live=path.join(root,'backend-release/dist-preview/src');
const ts=mod.createRequire(path.join(repo,'package.json'))('typescript');
const edits=[],pending=new Map();
const load=rel=>pending.get(rel)??fs.readFileSync(path.join(repo,'src',rel),'utf8');
const save=(rel,s)=>{const p=path.join(repo,'src',rel),before=fs.existsSync(p)?fs.readFileSync(p,'utf8'):null;if(before===s)return;pending.set(rel,s);edits.push({file:'src/'+rel,before:before===null?null:crypto.createHash('sha256').update(before).digest('hex'),after:crypto.createHash('sha256').update(s).digest('hex')});};
const yes=fields=>'{ '+fields.split(' ').map(f=>f+': true').join(', ')+' }';
function project(s,methods,model,projection){
 const ast=ts.createSourceFile('source.ts',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS),changes=[];
 function walk(n,current){if(ts.isMethodDeclaration(n))current=n.name.getText(ast);
  if(methods.includes(current)&&ts.isCallExpression(n)&&new RegExp('^(?:this\\.prisma|tx|client)\\.'+model+'\\.(?:findMany|findFirst|findUniqueOrThrow)$').test(n.expression.getText(ast))){
   const a=n.arguments[0];if(!a||!ts.isObjectLiteralExpression(a))throw Error('EXPECTED_OBJECT '+current);
   if(a.properties.some(p=>ts.isPropertyAssignment(p)&&p.name.getText(ast)==='select'))return;
   const inc=a.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText(ast)==='include');if(inc)changes.push({at:inc.getStart(ast),end:inc.end+(s[inc.end]===','?1:0),text:''});
   changes.push({at:a.getStart(ast)+1,text:'\n      select: '+projection+','});
  }ts.forEachChild(n,c=>walk(c,current));}
 walk(ast,'');if(!changes.length)throw Error('NO_SOURCE_MATCH '+model+' '+methods);
 for(const e of changes.sort((a,b)=>b.at-a.at))s=s.slice(0,e.at)+e.text+s.slice(e.end??e.at);return s;
}
function rawFromLive(s,rel,method,model,resultType){
 const runtime=fs.readFileSync(path.join(live,rel.replace(/\.ts$/,'.js')),'utf8');
 const ast=ts.createSourceFile('live.js',runtime,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);let replacement;
 function find(n,current){if(ts.isMethodDeclaration(n))current=n.name.getText(ast);if(current===method&&ts.isCallExpression(n)&&n.expression.getText(ast)==='this.prisma.$queryRaw'&&n.getText(ast).includes('public."'+model+'"'))replacement=n.getText(ast).replaceAll('client_1.Prisma','Prisma').replace('this.prisma.$queryRaw(',`this.prisma.$queryRaw<${resultType}[]>(`);ts.forEachChild(n,c=>find(c,current));}find(ast,'');
 if(!replacement)throw Error('NO_LIVE_RAW '+method+' '+model);
 const source=ts.createSourceFile('source.ts',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);let found;
 function change(n,current){if(ts.isMethodDeclaration(n))current=n.name.getText(source);if(current===method&&ts.isCallExpression(n)&&n.expression.getText(source)==='this.prisma.'+model[0].toLowerCase()+model.slice(1)+'.findMany')found={a:n.getStart(source),b:n.end};ts.forEachChild(n,c=>change(c,current));}change(source,'');
 if(!found)throw Error('NO_TYPED_RAW_MATCH '+method+' '+model);return s.slice(0,found.a)+replacement+s.slice(found.b);
}
let s=load('business-dashboards/business-dashboards.service.ts');
s=rawFromLive(s,'business-dashboards/business-dashboards.service.ts','treasury','TreasuryPosition','Pick<Prisma.TreasuryPositionGetPayload<Record<string, never>>, "assetCode"|"sponsorReserve"|"requiredReserve"|"availableBalance"|"authorizationHold"|"pendingSettlement"|"updatedAt">');
s=rawFromLive(s,'business-dashboards/business-dashboards.service.ts','settlement','TreasuryPosition','Pick<Prisma.TreasuryPositionGetPayload<Record<string, never>>, "assetCode"|"availableBalance"|"authorizationHold"|"pendingSettlement">');
s=project(s,['settlement'],'walletOperation',yes('id status amount assetCode sourceAccountId journalIds createdAt completedAt'));
s=s.replace('include: { entries: true }, orderBy:','select: { id: true, referenceType: true, referenceId: true, postedAt: true, entries: { select: { side: true, amount: true, assetCode: true, walletAccountId: true } } }, orderBy:');
s=project(s,['risk'],'cardTransaction',yes('status amountMinor providerTransactionId cardId currency occurredAt'));save('business-dashboards/business-dashboards.service.ts',s);
s=load('admin-card-config/admin-card-config.service.ts');
s=project(s,['listProducts'],'cardProductTemplate',yes('id tenantId environment code name cardType currency active cardIssueFee cardMonthlyFee usdtDepositRate cardSpendRate assetWithdrawRate cashWithdrawRate thirdPartyPayRate referralFeeRate effectiveAt createdAt updatedAt'));
s=project(s,['getFeePolicy'],'tenantFeePolicy',yes('id version active effectiveAt cardIssueFeeCap cardMonthlyFeeCap usdtDepositRateCap cardSpendRateCap assetWithdrawRateCap cashWithdrawRateCap thirdPartyPayRateCap referralFeeRateCap cardIssueFeeDefault cardMonthlyFeeDefault usdtDepositRateDefault cardSpendRateDefault assetWithdrawRateDefault cashWithdrawRateDefault thirdPartyPayRateDefault referralFeeRateDefault'));
const defaultFields='cardIssueFee cardMonthlyFee usdtDepositRate cardSpendRate assetWithdrawRate cashWithdrawRate thirdPartyPayRate referralFeeRate'.split(' ');
const marker='  private feePolicyView(policy: {';if(!s.includes(marker))throw Error('POLICY_SOURCE_DRIFT');s=s.replace(marker,marker+'\n'+defaultFields.filter(x=>x!=='referralFeeRate').map(x=>'    '+x+'Default: Prisma.Decimal;').join('\n'));
s=s.replace('      caps: {','      defaults: { '+defaultFields.map(x=>x+': policy.'+x+'Default.toFixed()').join(', ')+' },\n      caps: {');save('admin-card-config/admin-card-config.service.ts',s);
for(const [rel,methods,model,fields] of [
 ['evidence-center/evidence-center.service.ts',['list'],'evidenceArtifact','id tenantId environment category operation traceId httpStatus latencyMs result blocker contentHash capturedAt createdById createdAt'],
 ['event-bus/domain-event-bus.service.ts',['list'],'webhookEvent','id tenantId environment provider externalId eventType status attempts nextAttemptAt processedAt processingStartedAt traceId financialPostedAt financialJournalIds createdAt updatedAt'],
 ['support-cases/support-case.service.ts',['list','find'],'supportCase','id tenantId environment traceId reason status resolution version createdBy assignedTo createdAt updatedAt closedAt'],
 ['treasury/treasury.service.ts',['retrieveFundsInstruction'],'walletOperation','id tenantId environment type status idempotencyKey assetCode amount sourceAccountId destinationAccountId externalReference journalIds failureReason createdAt completedAt']])save(rel,project(load(rel),methods,model,yes(fields)));
s=load('merchant-payment/merchant-payment.service.ts');
s=project(s,['listMerchants'],'merchant',yes('id tenantId environment externalMerchantId name mcc settlementAssetCode status createdAt updatedAt'));
s=project(s,['paymentHistory','retrieve'],'merchantPayment',yes('id tenantId environment merchantId walletAccountId cardId status assetCode amount journalIds settlementBatchId createdAt authorizedAt clearedAt settledAt reversedAt refundedAt externalReference customerExternalId idempotencyKey updatedAt').replace(/ }$/,', merchant: { select: { id: true, name: true, externalMerchantId: true, mcc: true, settlementAssetCode: true, status: true, createdAt: true } }, settlementBatch: { select: { id: true, status: true, assetCode: true, totalAmount: true, itemCount: true, completedAt: true, createdAt: true } } }'));
s=project(s,['merchantDetail'],'merchant',yes('id tenantId environment externalMerchantId name mcc settlementAssetCode status createdAt updatedAt').replace(/ }$/,', payments: { select: { id: true, tenantId: true, environment: true, merchantId: true, walletAccountId: true, cardId: true, status: true, assetCode: true, amount: true, journalIds: true, settlementBatchId: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 }, qrCodes: { select: { id: true, merchantId: true, assetCode: true, amount: true, status: true, expiresAt: true, paidPaymentId: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 20 } }'));save('merchant-payment/merchant-payment.service.ts',s);
s=load('card-service/card.service.ts');s=project(s,['adminTransactionCard','getAdminCardTransaction'],'card',yes('id tenantId environment providerPublicToken status provider'));
s=project(s,['listAdminCardTransactions','getAdminCardTransaction'],'cardTransaction',yes('id cardId tenantId environment status amountMinor authorizedAmountMinor clearedAmountMinor settledAmountMinor reversedAmountMinor refundedAmountMinor currency merchantName merchantCategory occurredAt'));
s=s.replace('await this.prisma.cardEvent.create({ data: {','await this.prisma.cardEvent.create({ select: { id: true }, data: {');save('card-service/card.service.ts',s);
s=load('operations-trace/operations-trace.service.ts');
const trace={walletOperation:'id sourceAccountId destinationAccountId journalIds assetCode status type completedAt amount externalReference createdAt',merchantPayment:'id walletAccountId cardId merchantId settlementBatchId journalIds assetCode status amount externalReference createdAt',cardTransaction:'id walletAccountId cardId journalIds currency status occurredAt settledAmountMinor providerTransactionId amountMinor authorizedAmountMinor clearedAmountMinor reversedAmountMinor refundedAmountMinor traceId',webhookEvent:'id financialJournalIds financialPostedAt eventType provider externalId status attempts traceId createdAt',walletAccount:'id customerId assetCode accountCode purpose status postedBalance pendingBalance',card:'id customerId type status last4 currency createdAt',merchant:'id externalMerchantId name status settlementAssetCode',customer:'id externalUserId kycStatus createdAt',treasuryPosition:'id assetCode sponsorReserve requiredReserve availableBalance authorizationHold pendingSettlement',auditLog:'id actorType action resource resourceId requestId metadata createdAt'};
for(const [model,fields] of Object.entries(trace))s=project(s,['trace'],model,yes(fields));
s=project(s,['trace'],'journal',yes('id referenceType referenceId idempotencyKey status postedAt').replace(/ }$/,', entries: { select: { id: true, walletAccountId: true, side: true, amount: true, assetCode: true, memo: true } } }'));
s=project(s,['trace'],'settlementBatch',yes('id status assetCode totalAmount itemCount createdAt completedAt').replace(/ }$/,', items: { select: { id: true, merchantPaymentId: true, status: true, amount: true, assetCode: true, journalId: true } } }'));
s=s.replace('lastError: webhook.lastError','lastError: "NOT_EXPOSED_IN_READ_ONLY_PREVIEW"').replace('metadata: audit.metadata,','metadata: { externalProviderCalled: this.auditExternalProviderCalled(audit.metadata) },');save('operations-trace/operations-trace.service.ts',s);
s=load('cards/card-timeline-pagination.ts');s=s.replace('"CARD_TRANSACTIONS_RETRIEVED"','"CARD_TRANSACTIONS_RETRIEVED", "ADMIN_CARD_TRANSACTIONS_RETRIEVED", "ADMIN_CARD_TRANSACTION_RETRIEVED"');save('cards/card-timeline-pagination.ts',s);
s=load('settlement/settlement.service.ts');
for(const [model,type] of [['MerchantPayment','Pick<Prisma.MerchantPaymentGetPayload<Record<string, never>>, "assetCode"|"amount">'],['CardTransaction','Pick<Prisma.CardTransactionGetPayload<Record<string, never>>, "currency"|"authorizedAmountMinor"|"clearedAmountMinor"|"settledAmountMinor"|"reversedAmountMinor">'],['TreasuryPosition','Pick<Prisma.TreasuryPositionGetPayload<Record<string, never>>, "assetCode"|"pendingSettlement"|"authorizationHold">']])s=rawFromLive(s,'settlement/settlement.service.ts','reconcile',model,type);
save('settlement/settlement.service.ts',s);
// Add the already-deployed read helpers, without altering expiry, credentials or validation rules.
s=load('launch/preview-profile.ts');s+='\nexport const windowPreview = (env: Record<string, unknown> = process.env): boolean => env.FASTLINK_PREVIEW_DEPLOYMENT_PROFILE === "B17_READONLY_MONTH_V1";\nexport const adminOnlyPreview = (env: Record<string, unknown> = process.env): boolean => windowPreview(env) && env.FASTLINK_PREVIEW_SCOPE === "ADMIN_ONLY";\n';save('launch/preview-profile.ts',s);
s=load('admin-card-config/admin-card-config.controller.ts');s='import { adminOnlyPreview } from "../launch/preview-profile";\n'+s;
for(const name of ['listProducts','feePolicy']){const ast=ts.createSourceFile('s.ts',s,ts.ScriptTarget.Latest,true);let method;function walk(n){if(ts.isMethodDeclaration(n)&&n.name.getText(ast)===name)method=n;ts.forEachChild(n,walk)}walk(ast);if(!method)throw Error('NO_READ_CONTROLLER');let text=method.getText(ast).replace('this.auth(request)','this.readAuth(tenantId, request)').replace('this.service.listProducts(tenantId,','this.service.listProducts(auth.authorizedTenantId,').replace('this.service.getFeePolicy(tenantId,','this.service.getFeePolicy(auth.authorizedTenantId,');s=s.slice(0,method.getStart(ast))+text+s.slice(method.end);}
s=s.replace('  private auth(request: AuthenticatedRequest) {',`  private readAuth(tenantId: string, request: AuthenticatedRequest) {
    const auth = request.fastlinkAuth;
    if (!auth || auth.actorType !== "ADMIN" || !auth.actorId || auth.authorizedTenantId !== tenantId || !auth.permissions?.some(p => ["*", "admin:*", "admin:read"].includes(p))) throw new ForbiddenException("Card configuration read scope is unavailable");
    if (auth.environment === Environment.SANDBOX) return { ...this.auth(request), authorizedTenantId: tenantId };
    if (!adminOnlyPreview() || auth.environment !== Environment.TEST || auth.tenantId !== tenantId) throw new ForbiddenException("Card configuration read scope is unavailable");
    return { ...auth, authorizedTenantId: tenantId };
  }
  private auth(request: AuthenticatedRequest) {`);save('admin-card-config/admin-card-config.controller.ts',s);
save('launch/admin-restored-read-routing.ts',fs.readFileSync(path.resolve(root,'../../ci-adaptation-worktree/src/launch/admin-restored-read-routing.ts'),'utf8'));
s=load('launch/preview-readonly-policy.ts');s='import { adminOnlyPreview } from "./preview-profile"\nimport { restoredAdminReadAllowed } from "./admin-restored-read-routing"\n'+s;s=s.replace("  if (walletOnlyPreview()) {",`  if (adminOnlyPreview()) {
    if (method === 'GET' && /^\\/api\\/health(?:\\/readiness)?$/.test(target)) return true
    return method === 'GET' ? /^\\/api\\/admin\\/auth\\/me$/.test(target) || restoredAdminReadAllowed(target.slice(4), method)
      : method === 'POST' && /^\\/api\\/admin\\/auth\\/(?:login|logout)$/.test(target)
  }
  if (walletOnlyPreview()) {`);save('launch/preview-readonly-policy.ts',s);
s=load('launch/launch.module.ts');const modules=[['tenants/tenants','Tenants'],['settlement/settlement','Settlement'],['admin-card-config/admin-card-config','AdminCardConfig'],['business-dashboards/business-dashboards','BusinessDashboards'],['merchant-payment/merchant-payment','MerchantPayment'],['api-clients/api-clients','ApiClients'],['event-bus/domain-event-bus','DomainEventBus'],['evidence-center/evidence-center','EvidenceCenter'],['integration-readiness/integration-readiness','IntegrationReadiness']];
s=s.replace("import { previewMode,", "import { adminOnlyPreview, previewMode,");s=modules.map(([rel,n])=>`import { ${n}Module } from '../${rel}.module';`).join('\n')+'\n'+s;s=s.replace('WalletModule, EndUserKycStatusModule,','WalletModule, ...(adminOnlyPreview() ? ['+modules.map(([,n])=>n+'Module').join(', ')+'] : []), EndUserKycStatusModule,');save('launch/launch.module.ts',s);
for(const [rel,s] of pending){const p=path.join(repo,'src',rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,s);}
fs.writeFileSync(path.join(root,'SOURCE-BACKPORT-CHANGES.json'),JSON.stringify({mode:'typed source backport only; no resources or SQL',base:'e88c05a4ea55c15ab00cfb7ffbe9f88b66d3b34c',edits,remaining:['wallet operation read projection','typed compilation diagnostics','existing preview initialization/lifecycle source divergence; not changed automatically']},null,2));
console.log(JSON.stringify({sourceFiles:edits.length,sqlExecuted:false,network:false}));
