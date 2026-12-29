const fs=require('node:fs'),path=require('node:path');
const root='/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/fl-launch-b13/fastlik-backend/src';
const read=f=>fs.readFileSync(path.join(root,f),'utf8'),write=(f,s)=>fs.writeFileSync(path.join(root,f),s);
write('onboarding/dto/admin-user-directory.dto.ts',`import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { KycStatus } from '@prisma/client';
import { UserEnvironmentQueryDto } from './user-onboarding.dto';

export class AdminUserDirectoryQueryDto extends UserEnvironmentQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(99_999_999) offset = 0;
  @IsOptional() @IsString() @Length(1, 100) search?: string;
  @IsOptional() @IsEnum(KycStatus) kycStatus?: KycStatus;
}
`);
let s=read('onboarding/user-onboarding.controller.ts');s="import { adminOnlyPreview } from '../launch/preview-profile';\nimport { AdminUserDirectoryQueryDto } from './dto/admin-user-directory.dto';\n"+s;
s=s.replace("list(@Param('tenantId') tenantId: string, @Query() query: UserEnvironmentQueryDto) {\n    return this.users.list(tenantId, query.environment);",`list(@Param('tenantId') tenantId: string, @Query() query: AdminUserDirectoryQueryDto, @Req() request: AuthenticatedRequest) {
    const auth = request.fastlinkAuth;
    if (adminOnlyPreview() && (!auth || auth.authorizedTenantId !== tenantId || auth.tenantId !== tenantId || auth.environment !== query.environment)) throw new NotFoundException('User not found');
    return this.users.list(adminOnlyPreview() ? auth!.authorizedTenantId! : tenantId, query.environment, query);`);
s=s.replace('retrieve(@Param("tenantId") tenantId: string, @Param("userId") userId: string, @Query() query: UserEnvironmentQueryDto) {\n    return this.users.retrieve(tenantId, userId, query.environment);',`retrieve(@Param("tenantId") tenantId: string, @Param("userId") userId: string, @Query() query: UserEnvironmentQueryDto, @Req() request: AuthenticatedRequest) {
    const auth = request.fastlinkAuth;
    if (adminOnlyPreview() && (!auth || auth.authorizedTenantId !== tenantId || auth.tenantId !== tenantId || auth.environment !== query.environment)) throw new NotFoundException('User not found');
    return this.users.retrieve(adminOnlyPreview() ? auth!.authorizedTenantId! : tenantId, userId, query.environment);`);write('onboarding/user-onboarding.controller.ts',s);
s=read('onboarding/user-onboarding.service.ts');s="import { adminOnlyPreview } from '../launch/preview-profile';\nimport { AdminUserDirectoryQueryDto } from './dto/admin-user-directory.dto';\n"+s;
s=s.replace('    const customer = await this.prisma.customer.findFirst({ where: { id: userId, tenantId, environment }, select: PUBLIC_USER_SELECT });',`    if (adminOnlyPreview()) {
      if (environment !== Environment.TEST) throw new NotFoundException('User not found');
      const customer = await this.prisma.customer.findFirst({ where: { id: userId, tenantId, environment }, select: PREVIEW_USER_READ_SELECT });
      if (!customer) throw new NotFoundException('User not found');
      return previewUserRead(customer);
    }
    const customer = await this.prisma.customer.findFirst({ where: { id: userId, tenantId, environment }, select: PUBLIC_USER_SELECT });`);
s=s.replace('async list(tenantId: string, environment: Environment) {',`async list(tenantId: string, environment: Environment, query?: AdminUserDirectoryQueryDto) {
    if (adminOnlyPreview()) {
      if (environment !== Environment.TEST) throw new NotFoundException('Users unavailable');
      const limit = query?.limit ?? 25, offset = query?.offset ?? 0;
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger(offset) || offset < 0 || offset > 99_999_999) throw new BadRequestException('Invalid user page');
      const search = query?.search?.trim();
      if (search && (search.length > 100 || /[\\x00-\\x1f\\x7f]/.test(search))) throw new BadRequestException('Invalid user search');
      if (query?.kycStatus && !Object.values(KycStatus).includes(query.kycStatus)) throw new BadRequestException('Invalid KYC status');
      const where: Prisma.CustomerWhereInput = { tenantId, environment, ...(search ? { id: { contains: search } } : {}), ...(query?.kycStatus ? { kycStatus: query.kycStatus } : {}) };
      const [rows, total] = await Promise.all([
        this.prisma.customer.findMany({ where, select: PREVIEW_USER_READ_SELECT, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: limit, skip: offset }),
        this.prisma.customer.count({ where }),
      ]);
      return { data: rows.map(previewUserRead), total, limit, offset };
    }`);
s=s.replace('const TX_OPTIONS =',`// Only already-granted columns. No PII placeholders or authority expansion.
const PREVIEW_USER_READ_SELECT = { id: true, tenantId: true, environment: true, kycStatus: true, createdAt: true } as const;
function previewUserRead(row: { id: string; tenantId: string; environment: Environment; kycStatus: KycStatus; createdAt: Date }) {
  return { userId: row.id, tenantId: row.tenantId, environment: row.environment, kycStatus: row.kycStatus, createdAt: row.createdAt.toISOString() };
}
const TX_OPTIONS =`);write('onboarding/user-onboarding.service.ts',s);
// The existing B10 outer gate must inherit the deployed exact read routing too.
s=read('launch/b10-policy.ts');s="import { restoredAdminReadAllowed } from './admin-restored-read-routing';\nimport { adminOnlyPreview } from './preview-profile';\n"+s;
s=s.replace('export const adminRequestAllowed = (path: string, method = \'GET\') => allowed(path, method, admin);',"export const adminRequestAllowed = (path: string, method = 'GET') => allowed(path, method, admin) || (adminOnlyPreview() && restoredAdminReadAllowed(path, method));");write('launch/b10-policy.ts',s);
console.log('EXISTING_USER_LIST_DETAIL_WIRED_WITH_FIVE_ALREADY_GRANTED_FIELDS_ONLY');
