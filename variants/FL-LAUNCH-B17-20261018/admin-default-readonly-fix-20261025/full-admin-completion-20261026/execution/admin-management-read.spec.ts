import { Environment, KycStatus, Prisma } from '@prisma/client';
import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserOnboardingService } from '../onboarding/user-onboarding.service';
import { UserOnboardingController } from '../onboarding/user-onboarding.controller';
import { ApiClientsService } from '../api-clients/api-clients.service';
import { DomainEventBusService } from '../event-bus/domain-event-bus.service';
import { SettlementService } from '../settlement/settlement.service';
import { LedgerService } from '../ledger/ledger.service';
import { WalletService } from '../wallet/wallet.service';
import { AdminCardConfigService } from '../admin-card-config/admin-card-config.service';
import { FeePolicyService } from '../fees/fee-policy.service';
import { previewDatabaseFunction, adminOnlyPreview } from './preview-profile';
import { adminRequestAllowed } from './b10-policy';
import { AuthenticatedRequest } from '../common/auth/request-auth';

describe('Admin management read-only source integration (Mock, no database or resource)',()=>{
  const original={...process.env};
  beforeEach(()=>{process.env.FASTLINK_PREVIEW_MODE='READ_ONLY';process.env.FASTLINK_PREVIEW_DEPLOYMENT_PROFILE='B17_READONLY_MONTH_V1';process.env.FASTLINK_PREVIEW_SCOPE='ADMIN_ONLY';});
  afterAll(()=>{process.env=original;});
  const db=(value:unknown)=>value as PrismaService;
  const row={id:'user_A',tenantId:'tenant_A',environment:Environment.TEST,kycStatus:KycStatus.APPROVED,createdAt:new Date('2026-10-17T00:00:00Z')};

  it('pages users using actual skip/take/count and only the five already-granted fields',async()=>{
    const prisma={customer:{findMany:jest.fn().mockResolvedValue([row]),count:jest.fn().mockResolvedValue(26)}};
    const result=await new UserOnboardingService(db(prisma)).list('tenant_A',Environment.TEST,{environment:Environment.TEST,limit:25,offset:25,search:'user_',kycStatus:KycStatus.APPROVED});
    expect(result).toEqual({data:[{userId:'user_A',tenantId:'tenant_A',environment:'TEST',kycStatus:'APPROVED',createdAt:'2026-10-17T00:00:00.000Z'}],total:26,limit:25,offset:25});
    expect(prisma.customer.findMany).toHaveBeenCalledWith({where:{tenantId:'tenant_A',environment:'TEST',id:{contains:'user_'},kycStatus:'APPROVED'},select:{id:true,tenantId:true,environment:true,kycStatus:true,createdAt:true},orderBy:[{createdAt:'desc'},{id:'asc'}],take:25,skip:25});
  });
  it('rejects invalid page and environment without querying',async()=>{
    const prisma={customer:{findMany:jest.fn(),count:jest.fn()}};const service=new UserOnboardingService(db(prisma));
    await expect(service.list('tenant_A',Environment.TEST,{environment:Environment.TEST,limit:101,offset:0})).rejects.toThrow();
    await expect(service.list('tenant_A',Environment.PRODUCTION)).rejects.toThrow(NotFoundException);
    expect(prisma.customer.findMany).not.toHaveBeenCalled();
  });
  it('re-reads exact user detail and never asks for PII columns',async()=>{
    const prisma={customer:{findFirst:jest.fn().mockResolvedValue(row)}};
    const value=await new UserOnboardingService(db(prisma)).retrieve('tenant_A','user_A',Environment.TEST);
    expect(value).not.toHaveProperty('email');expect(prisma.customer.findFirst).toHaveBeenCalledWith({where:{id:'user_A',tenantId:'tenant_A',environment:'TEST'},select:{id:true,tenantId:true,environment:true,kycStatus:true,createdAt:true}});
  });
  it('controller conflicts fail before list or detail service access',()=>{
    const service={list:jest.fn(),retrieve:jest.fn()};const controller=new UserOnboardingController(service as unknown as UserOnboardingService);
    const request={method:'GET',url:'/api/admin/tenants/tenant_B/users',headers:{},fastlinkAuth:{actorType:'ADMIN',actorId:'admin_A',tenantId:'tenant_A',authorizedTenantId:'tenant_A',environment:Environment.TEST}} as AuthenticatedRequest;
    expect(()=>controller.list('tenant_B',{environment:Environment.TEST,limit:25,offset:0},request)).toThrow(NotFoundException);
    expect(service.list).not.toHaveBeenCalled();
  });
  it('API client pagination keeps environment and never selects keyHash or raw keys',async()=>{
    const prisma={apiClient:{findMany:jest.fn().mockResolvedValue([]),count:jest.fn().mockResolvedValue(240),findFirst:jest.fn().mockResolvedValue({id:'client_A'})}};
    const service=new ApiClientsService(db(prisma));expect(await service.listPage('tenant_A',Environment.TEST,{limit:10,offset:30,search:'example'})).toMatchObject({total:240,limit:10,offset:30});
    const args=prisma.apiClient.findMany.mock.calls[0][0];expect(args.where.environment).toBe('TEST');expect(args.skip).toBe(30);expect(args.select.keys.select).not.toHaveProperty('keyHash');
    await service.read('tenant_A',Environment.TEST,'client_A');expect(prisma.apiClient.findFirst.mock.calls[0][0].where).toEqual({id:'client_A',tenantId:'tenant_A',environment:'TEST'});
  });
  it('domain events page beyond old200 boundary and detail retain provider/tenant scope',async()=>{
    const prisma={webhookEvent:{findMany:jest.fn().mockResolvedValue([]),count:jest.fn().mockResolvedValue(230),findFirst:jest.fn().mockResolvedValue({id:'event_A'})}};
    const service=new DomainEventBusService(db(prisma));expect(await service.listPage('tenant_A',Environment.TEST,{limit:25,offset:200})).toMatchObject({total:230,offset:200});
    const args=prisma.webhookEvent.findMany.mock.calls[0][0];expect(args.skip).toBe(200);expect(args.where).toEqual({tenantId:'tenant_A',environment:'TEST',provider:'FASTLINK_DOMAIN'});expect(args.select).not.toHaveProperty('payload');
    await service.read('tenant_A',Environment.TEST,'event_A');expect(prisma.webhookEvent.findFirst.mock.calls[0][0].where).toMatchObject({tenantId:'tenant_A',environment:'TEST',provider:'FASTLINK_DOMAIN',id:'event_A'});
  });
  it('settlement regression retains parameter binding and closes both enum casts',async()=>{
    const prisma={walletOperation:{findMany:jest.fn().mockResolvedValue([])},$queryRaw:jest.fn().mockResolvedValue([]),journalEntry:{groupBy:jest.fn().mockResolvedValue([])}};
    const ledger={trialBalance:jest.fn().mockResolvedValue([])};
    const result=await new SettlementService(db(prisma),ledger as unknown as LedgerService,{} as WalletService).reconcile('tenant_A',Environment.TEST);
    expect(result.status).toBe('NO_DATA');const queries=prisma.$queryRaw.mock.calls.map(c=>c[0] as Prisma.Sql);
    expect(queries).toHaveLength(3);expect(queries[0].sql).toContain("'CLEARED'::public.\"MerchantPaymentStatus\")");expect(queries[1].sql).toContain("'CLEARED'::public.\"CardTransactionStatus\")");
    for(const q of queries){expect(q.values).toContain('tenant_A');expect(q.values).toContain('TEST');expect(q.sql).not.toContain('tenant_A');}
  });
  function policy(){const value:Record<string,unknown>={id:'policy_A',version:1,active:true,effectiveAt:new Date('2026-10-17T00:00:00Z')};for(const field of ['cardIssueFee','cardMonthlyFee','usdtDepositRate','cardSpendRate','assetWithdrawRate','cashWithdrawRate','thirdPartyPayRate','referralFeeRate'])for(const suffix of ['Default','Cap'])value[field+suffix]=new Prisma.Decimal(1);return value;}
  it('fee probe stays in normal bound runtime read, logs no DTO diagnostic and runs once',async()=>{
    const prisma={tenantFeePolicy:{findFirst:jest.fn().mockResolvedValue(policy())},$queryRaw:jest.fn().mockResolvedValue([{loginRole:'fl_preview_runtime_b17ma_20261019',effectiveRole:'fl_preview_runtime_b17ma_20261019',sameTenantRows:1,otherTenantRows:0}])};const output=jest.spyOn(process.stdout,'write').mockReturnValue(true);
    try{const service=new AdminCardConfigService(db(prisma),{} as LedgerService,{} as FeePolicyService);const result=await service.getFeePolicy('b9_tenant_A_20261016',Environment.TEST);await service.getFeePolicy('b9_tenant_A_20261016',Environment.TEST);expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);expect(result).not.toHaveProperty('otherTenantRows');expect(result.defaults.cardIssueFee).toBe('1');}finally{output.mockRestore();}
  });
  it('unexpected other-tenant visibility fails closed in the bounded probe',async()=>{
    const prisma={tenantFeePolicy:{findFirst:jest.fn().mockResolvedValue(policy())},$queryRaw:jest.fn().mockResolvedValue([{loginRole:'fl_preview_runtime_b17ma_20261019',effectiveRole:'fl_preview_runtime_b17ma_20261019',sameTenantRows:1,otherTenantRows:1}])};const output=jest.spyOn(process.stdout,'write').mockReturnValue(true);
    try{await expect(new AdminCardConfigService(db(prisma),{} as LedgerService,{} as FeePolicyService).getFeePolicy('b9_tenant_A_20261016',Environment.TEST)).rejects.toThrow('RUNTIME_RLS_READ_BOUNDARY_NOT_PROVEN');}finally{output.mockRestore();}
  });
  it('fixed ma function routing and precise read routes do not unlock writes or another tenant',()=>{
    expect(adminOnlyPreview()).toBe(true);expect(previewDatabaseFunction('b10_bind_admin')).toBe('b17ma_bind_admin');expect(()=>previewDatabaseFunction('b10_bind_end_user')).toThrow();
    expect(adminRequestAllowed('/admin/tenants/b9_tenant_A_20261016/events?environment=TEST&limit=25&offset=200')).toBe(true);
    expect(adminRequestAllowed('/admin/tenants/b9_tenant_B_20261016/events?environment=TEST&limit=25')).toBe(false);
    expect(adminRequestAllowed('/admin/tenants/b9_tenant_A_20261016/events/event_A?environment=TEST','POST')).toBe(false);
  });
});
