const fs=require('node:fs'),path=require('node:path');
const root='/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/fl-launch-b13/fastlik-backend';
const live=path.join(__dirname,'backend-release/dist-preview/src/launch');
const mapped=name=>JSON.parse(fs.readFileSync(path.join(live,name+'.js.map'),'utf8')).sourcesContent[0];
const put=(name,s)=>fs.writeFileSync(path.join(root,'src/launch',name),s);
// The maps are historical inputs, not authority: these exact deltas were read from the current running package.
let s=mapped('preview-profile').replaceAll('B17_READONLY_WINDOW_V1','B17_READONLY_MONTH_V1').replaceAll('fl_preview_runtime_b17a2_20261019','fl_preview_runtime_b17ma_20261019').replaceAll('fl_preview_runtime_b17w2_20261019','fl_preview_runtime_b17mw_20261019').replaceAll("'b17a2_'","'b17ma_'").replaceAll("'b17w2_'","'b17mw_'").replace('deadline>Date.now()+24*3600000','deadline>Date.now()+32*24*3600000');
put('preview-profile.ts',s);
put('safe-startup-diagnostics.ts',mapped('safe-startup-diagnostics'));
const identity=`type ProtectedIdentity = {role:string;roleOID:number;database:string;schema:string;superuser:boolean;bypass:boolean;createRole:boolean;validUntil:Date|string};
type FenceClock={now:()=>number;schedule:(action:()=>void,delay:number)=>unknown;cancel:(handle:unknown)=>void};\n`;
s=fs.readFileSync(path.join(live,'preparation-fence.js'),'utf8');s=s.slice(s.indexOf('function preparationFence'));
s=s.replace('function preparationFence(env, clock, expire, protectedIdentity)', 'export function preparationFence(env:Record<string,string|undefined>, clock:FenceClock, expire:()=>void, protectedIdentity?:ProtectedIdentity)')
 .replace('let monthBound = false, stopped = false, handle;', 'let monthBound = false, stopped = false; let handle:unknown;')
 .replace('new Date(p.validUntil).getTime()',"new Date(p.validUntil instanceof Date ? p.validUntil.getTime() : p.validUntil).getTime()")
 .replace('observeRoleLease(value)', 'observeRoleLease(value:number)');put('preparation-fence.ts',identity+s);
s=fs.readFileSync(path.join(live,'b17-runtime-budget.js'),'utf8');s=s.slice(s.indexOf('function readTxBytes'));
s="import {readFileSync} from 'node:fs';\n"+s.replace('function readTxBytes(text)', 'export function readTxBytes(text:string)').replace('function budgetDecision(now, start, stop, previous, current, baseline, allowance)', 'export function budgetDecision(now:number,start:number,stop:number,previous:bigint,current:bigint,baseline:bigint,allowance:bigint)').replace('function startWindowBudget(env, shutdown)', 'export function startWindowBudget(env:Record<string,string|undefined>,shutdown:(reason:string)=>void)').replaceAll('(0, node_fs_1.readFileSync)', 'readFileSync');
put('b17-runtime-budget.ts',s);
s=mapped('main');
const a=s.indexOf('  const prepareFence = preparationFence('),b=s.indexOf('  const server = express();',a);
if(a<0||b<0)throw Error('MAP_MAIN_LAYOUT_REFUSED');
const old=s.slice(a,b),callbackStart=old.indexOf('  },()=>{')+'  },()=>{'.length,callbackEnd=old.lastIndexOf('  });');
const expire=old.slice(callbackStart,callbackEnd);
s=s.slice(0,a)+'  let prepareFence:ReturnType<typeof preparationFence>|undefined;\n  const expireUnboundPreparation = () => {\n'+expire+'\n  };\n  cleanupBudget = () => {stopB17Meter();prepareFence?.clear();};\n'+s.slice(b);
s=s.replaceAll('prepareFence.clear()','prepareFence?.clear()');
s=s.replace("    const initialLeaseCap = Date.parse(process.env.B10_DEADLINE ?? '');",`    prepareFence = preparationFence(process.env, {now:()=>Date.now(),schedule:(action,delay)=>setTimeout(action,delay),cancel:handle=>clearTimeout(handle as NodeJS.Timeout)},expireUnboundPreparation,r);
    const initialLeaseCap = Date.parse(process.env.B10_DEADLINE ?? '');`);
s=s.replace("let startupStage='FIXED_PROFILE_VALIDATION';",`type RuntimeIdentity={role:string;database:string;schema:string;superuser:boolean;bypass:boolean;createRole:boolean;validUntil:Date;roleOID:number};
let startupStage='FIXED_PROFILE_VALIDATION';`);
s=s.replace('prisma.$queryRaw `SELECT session_user','prisma.$queryRaw<RuntimeIdentity[]> `SELECT session_user');
s=s.replace('const applyLease = (identity) => {','const applyLease = (identity:RuntimeIdentity) => {').replace('prepareFence.observeRoleLease(value)','prepareFence!.observeRoleLease(value)');
put('main.ts',s);
// This file is already maintained CommonJS source, not a generated service overlay.
fs.copyFileSync(path.join(live,'preview-private-bootstrap.cjs'),path.join(root,'src/launch/preview-private-bootstrap.cjs'));
const config=path.join(root,'tsconfig.preview.json');const cfg=JSON.parse(fs.readFileSync(config,'utf8'));cfg.compilerOptions.esModuleInterop=true;fs.writeFileSync(config,JSON.stringify(cfg,null,2)+'\n');
const interceptor=path.join(root,'src/launch/b10-scope.interceptor.ts');s=fs.readFileSync(interceptor,'utf8').replace('import { previewMode,','import { adminOnlyPreview, previewMode,');s=s.replace("      const rows=await root.$queryRaw<{pid:number;cleared:boolean}[]>`SELECT pg_catalog.pg_backend_pid() AS pid,\n        ${Prisma.raw('public.' + previewDatabaseFunction('b10_bind_end_user'))}(NULL) IS NULL AND ${adminCleared}","      const userCleared = adminOnlyPreview() ? Prisma.sql`TRUE` : Prisma.sql`${Prisma.raw('public.' + previewDatabaseFunction('b10_bind_end_user'))}(NULL) IS NULL`;\n      const rows=await root.$queryRaw<{pid:number;cleared:boolean}[]>`SELECT pg_catalog.pg_backend_pid() AS pid,\n        ${userCleared} AND ${adminCleared}");fs.writeFileSync(interceptor,s);
console.log('CURRENT_B17_BOOTSTRAP_SEMANTICS_BACKPORTED_NO_ENVIRONMENT_OR_LEASE_CHANGE');
