const fs=require('node:fs'),path=require('node:path');
const repo='/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/fl-launch-b13/fastlik-backend';
function edit(file,fn){const p=path.join(repo,'src',file),s=fs.readFileSync(p,'utf8');const out=fn(s);if(out===s)throw Error('NO_CHANGE '+file);fs.writeFileSync(p,out);}
edit('card-service/card.service.ts',s=>s.replace('private async adminTransactionCard(tenantId: string, cardId: string): Promise<CardRecord>','private async adminTransactionCard(tenantId: string, cardId: string): Promise<Pick<CardRecord, "id"|"tenantId"|"environment"|"providerPublicToken"|"status"|"provider">>').replace('private async readAudit(card: CardRecord,','private async readAudit(card: Pick<CardRecord, "id"|"tenantId"|"environment"|"status"|"provider">,').replace('await this.prisma.cardEvent.create({ data: {','await this.prisma.cardEvent.create({ select: { id: true }, data: {'));
edit('merchant-payment/merchant-payment.service.ts',s=>s.replace('private view(payment: MerchantPayment)', 'private view<T extends { amount: Prisma.Decimal }>(payment: T)'));
edit('treasury/treasury.service.ts',s=>s.replace('type FundsOperation = Prisma.WalletOperationGetPayload<Record<string, never>>;', 'type FundsOperation = Omit<Prisma.WalletOperationGetPayload<Record<string, never>>, "cardId"|"updatedAt">;'));
edit('wallet/wallet-accounting.service.ts',s=>{
 s='import { adminOnlyPreview } from "../launch/preview-profile";\n'+s;
 const a=s.indexOf('  private async operationView('),b=s.indexOf('\n  private operationByKey(',a);if(a<0||b<0)throw Error('OPERATION_VIEW_MISSING');let body=s.slice(a,b);
 body=body.replace('tx.walletOperation.findUniqueOrThrow({ where:', 'tx.walletOperation.findUniqueOrThrow({ ...(adminOnlyPreview() ? { select: { id: true, tenantId: true, environment: true, type: true, status: true, idempotencyKey: true, assetCode: true, amount: true, sourceAccountId: true, destinationAccountId: true, externalReference: true, journalIds: true, failureReason: true, createdAt: true, completedAt: true, updatedAt: true } } : {}), where:');
 const old='await tx.treasuryPosition.findUnique({\n      where: { tenantId_environment_assetCode: { tenantId: operation.tenantId, environment: operation.environment, assetCode: operation.assetCode } },\n    })';
 if(!body.includes(old))throw Error('TREASURY_READ_SOURCE_DRIFT');
 body=body.replace(old,'adminOnlyPreview() ? (await tx.$queryRaw<Pick<Prisma.TreasuryPositionGetPayload<Record<string, never>>, "tenantId"|"environment"|"assetCode"|"sponsorReserve"|"requiredReserve"|"availableBalance"|"authorizationHold"|"pendingSettlement">[]>(Prisma.sql`SELECT "tenantId", "environment", "assetCode", "sponsorReserve", "requiredReserve", "availableBalance", "authorizationHold", "pendingSettlement" FROM public."TreasuryPosition" WHERE "tenantId"=${operation.tenantId} AND "environment"=${operation.environment}::public."Environment" AND "assetCode"=${operation.assetCode}`))[0] ?? null : '+old);
 body=body.replace('include: { entries: true },','...(adminOnlyPreview() ? { select: { id: true, tenantId: true, environment: true, idempotencyKey: true, referenceType: true, referenceId: true, description: true, status: true, postedAt: true, createdAt: true, entries: { select: { id: true, journalId: true, tenantId: true, environment: true, walletAccountId: true, side: true, amount: true, assetCode: true, memo: true, createdAt: true } } } } : { include: { entries: true } }),');
 return s.slice(0,a)+body+s.slice(b);
});
edit('admin-card-config/admin-card-config.service.ts',s=>{
 s='import { adminOnlyPreview } from "../launch/preview-profile";\n'+s;
 s=s.replace('export class AdminCardConfigService {','export class AdminCardConfigService {\n  private previewRlsReadObserved = false;');
 const raw=fs.readFileSync(path.join(__dirname,'admin-card-config.service.rls-probe.js'),'utf8');
 const a=raw.indexOf('        // Bounded TEST preview verification'),b=raw.indexOf('        return this.feePolicyView(policy);',a);if(a<0||b<0)throw Error('SEALED_PROBE_NOT_FOUND');
 let probe=raw.slice(a,b).replace('require("../launch/preview-profile").adminOnlyPreview()', 'adminOnlyPreview()').replaceAll('this._previewRlsReadObserved','this.previewRlsReadObserved').replace('this.prisma.$queryRaw(client_1.Prisma.sql', 'this.prisma.$queryRaw<{loginRole:string;effectiveRole:string;sameTenantRows:number;otherTenantRows:number}[]>(Prisma.sql');
 return s.replace('    return this.feePolicyView(policy);',probe+'    return this.feePolicyView(policy);');
});
console.log('TYPED_READ_PROJECTION_AND_EXISTING_PROBE_BACKPORTED_NO_RUNTIME_EXECUTION');
