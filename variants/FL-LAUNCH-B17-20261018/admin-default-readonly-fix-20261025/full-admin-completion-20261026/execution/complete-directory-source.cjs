const fs=require('node:fs'),path=require('node:path');
const root='/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/fl-launch-b13/fastlik-backend/src';
const read=f=>fs.readFileSync(path.join(root,f),'utf8'),write=(f,s)=>fs.writeFileSync(path.join(root,f),s);
write('launch/admin-directory-read.dto.ts',`import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { UserEnvironmentQueryDto } from '../onboarding/dto/user-onboarding.dto';
import { BadRequestException } from '@nestjs/common';
export class AdminDirectoryReadQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(99_999_999) offset = 0;
  @IsOptional() @IsString() @Length(1,100) search?: string;
}
export class AdminEventReadQueryDto extends UserEnvironmentQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(99_999_999) offset = 0;
  @IsOptional() @IsString() @Length(1,100) search?: string;
}
export function directoryPage(query: AdminDirectoryReadQueryDto) {
  const limit=query.limit??25,offset=query.offset??0,search=query.search?.trim();
  if(!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(offset)||offset<0||offset>99_999_999||search&&(search.length>100||/[\\x00-\\x1f\\x7f]/.test(search)))throw new BadRequestException('Invalid directory page');
  return {limit,offset,search};
}
`);
let s=read('api-clients/api-clients.controller.ts');s=s.replace('Post, UseGuards','Post, Query, Req, NotFoundException, UseGuards');s="import { adminOnlyPreview } from '../launch/preview-profile';\nimport { AdminDirectoryReadQueryDto } from '../launch/admin-directory-read.dto';\nimport { AuthenticatedRequest } from '../common/auth/request-auth';\n"+s;
s=s.replace('@Get() list(@Param("tenantId") tenantId: string) { return this.clients.list(tenantId); }',`@Get() list(@Param("tenantId") tenantId: string, @Query() query: AdminDirectoryReadQueryDto, @Req() request: AuthenticatedRequest) {
    return adminOnlyPreview() ? this.clients.listPage(tenantId,this.readScope(request,tenantId).environment,query) : this.clients.list(tenantId);
  }
  @Get(':clientId') detail(@Param('tenantId') tenantId:string,@Param('clientId') clientId:string,@Req() request:AuthenticatedRequest) { return this.clients.read(tenantId,this.readScope(request,tenantId).environment,clientId); }
  private readScope(request:AuthenticatedRequest,tenantId:string) {
    const auth=request.fastlinkAuth;
    if(!adminOnlyPreview()||!auth||auth.tenantId!==tenantId||auth.authorizedTenantId!==tenantId||auth.environment!=='TEST')throw new NotFoundException('API client not found');
    return auth;
  }`);write('api-clients/api-clients.controller.ts',s);
s=read('api-clients/api-clients.service.ts').replace('import { Environment }','import { Environment, Prisma }');s="import { AdminDirectoryReadQueryDto, directoryPage } from '../launch/admin-directory-read.dto';\n"+s;
const clientSelect=`{ id:true, clientId:true, name:true, environment:true, scopes:true, isActive:true, createdAt:true, keys:{select:{keyPrefix:true,expiresAt:true,revokedAt:true,lastUsedAt:true}} }`;
s=s.replace('  async rotate(',`  async listPage(tenantId:string,environment:Environment,query:AdminDirectoryReadQueryDto) {
    const {limit,offset,search}=directoryPage(query);
    const where:Prisma.ApiClientWhereInput={tenantId,environment,...(search?{OR:[{id:{contains:search}},{name:{contains:search}},{clientId:{contains:search}}]}:{})};
    const [data,total]=await Promise.all([this.prisma.apiClient.findMany({where,select:${clientSelect},orderBy:[{createdAt:'desc'},{id:'asc'}],take:limit,skip:offset}),this.prisma.apiClient.count({where})]);
    return {data,total,limit,offset};
  }
  async read(tenantId:string,environment:Environment,id:string) {
    if(!/^[A-Za-z0-9_-]{2,128}$/.test(id))throw new NotFoundException('API client not found');
    const row=await this.prisma.apiClient.findFirst({where:{id,tenantId,environment},select:${clientSelect}});
    if(!row)throw new NotFoundException('API client not found');return row;
  }
  async rotate(`);write('api-clients/api-clients.service.ts',s);
s=read('event-bus/domain-event-bus.controller.ts').replace('Query, UseGuards','Query, Req, NotFoundException, UseGuards');s="import { adminOnlyPreview } from '../launch/preview-profile';\nimport { AdminEventReadQueryDto } from '../launch/admin-directory-read.dto';\nimport { AuthenticatedRequest } from '../common/auth/request-auth';\n"+s;
s=s.replace('import { UserEnvironmentQueryDto } from "../onboarding/dto/user-onboarding.dto";\n','');
s=s.replace('list(@Param("tenantId") tenantId: string, @Query() query: UserEnvironmentQueryDto) { return this.events.list(tenantId, query.environment); }',`list(@Param("tenantId") tenantId:string,@Query() query:AdminEventReadQueryDto,@Req() request:AuthenticatedRequest) {
    if(adminOnlyPreview()){this.readScope(request,tenantId,query.environment);return this.events.listPage(tenantId,query.environment,query);}
    return this.events.list(tenantId,query.environment);
  }
  @Get(':eventId') detail(@Param('tenantId') tenantId:string,@Param('eventId') eventId:string,@Query() query:AdminEventReadQueryDto,@Req() request:AuthenticatedRequest) { this.readScope(request,tenantId,query.environment);return this.events.read(tenantId,query.environment,eventId); }
  private readScope(request:AuthenticatedRequest,tenantId:string,environment:string) {
    const auth=request.fastlinkAuth;if(!adminOnlyPreview()||!auth||auth.tenantId!==tenantId||auth.authorizedTenantId!==tenantId||auth.environment!==environment||environment!=='TEST')throw new NotFoundException('Event not found');
  }`);write('event-bus/domain-event-bus.controller.ts',s);
s=read('event-bus/domain-event-bus.service.ts');s="import { AdminDirectoryReadQueryDto, directoryPage } from '../launch/admin-directory-read.dto';\nimport { NotFoundException } from '@nestjs/common';\n"+s;
if(!/import \{[^}]*Prisma[^}]*\} from ["']@prisma\/client/.test(s))s="import { Prisma } from '@prisma/client';\n"+s;
const eventSelect='{ id:true,tenantId:true,environment:true,provider:true,externalId:true,eventType:true,status:true,attempts:true,nextAttemptAt:true,processedAt:true,processingStartedAt:true,traceId:true,financialPostedAt:true,financialJournalIds:true,createdAt:true,updatedAt:true }';
const at=s.lastIndexOf('\n}');s=s.slice(0,at)+`
  async listPage(tenantId:string,environment:Environment,query:AdminDirectoryReadQueryDto) {
    const {limit,offset,search}=directoryPage(query);
    const where:Prisma.WebhookEventWhereInput={tenantId,environment,provider:'FASTLINK_DOMAIN',...(search?{OR:[{id:{contains:search}},{eventType:{contains:search}},{traceId:{contains:search}}]}:{})};
    const [data,total]=await Promise.all([this.prisma.webhookEvent.findMany({where,select:${eventSelect},orderBy:[{createdAt:'desc'},{id:'asc'}],take:limit,skip:offset}),this.prisma.webhookEvent.count({where})]);return {data,total,limit,offset};
  }
  async read(tenantId:string,environment:Environment,id:string) {
    if(!/^[A-Za-z0-9_-]{2,128}$/.test(id))throw new NotFoundException('Event not found');
    const row=await this.prisma.webhookEvent.findFirst({where:{id,tenantId,environment,provider:'FASTLINK_DOMAIN'},select:${eventSelect}});if(!row)throw new NotFoundException('Event not found');return row;
  }
`+s.slice(at);write('event-bus/domain-event-bus.service.ts',s);
console.log('DIRECTORY_PAGE_AND_FRESH_DETAIL_SOURCE_ONLY_NO_PAYLOAD_OR_KEY_SECRET_COLUMNS');
