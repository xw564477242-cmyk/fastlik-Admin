from pathlib import Path
r=Path(__file__).resolve().parent;d=r/'backend/launch'
def change(name,old,new,count=1):
 p=d/name;s=p.read_text()
 if s.count(old)!=count:raise RuntimeError(name+' binding count '+str(s.count(old)))
 p.write_text(s.replace(old,new))
imp='const { continuousPreview } = require("./continuous-preview.cjs");\n'
for n in ['main.js','b10-auth.js','b17-runtime-budget.js','preparation-fence.js','preview-profile.js','preview-private-bootstrap.cjs']:
 p=d/n;p.write_text(imp+p.read_text())
change('main.js','async function bootstrap() {','async function bootstrap() {\n    const continuous = continuousPreview(process.env);')
change('main.js','rolvaliduntil AS "validUntil"','rolvaliduntil::text AS "validUntil"')
change('main.js','    const applyLease = (identity) => {','    const applyLease = (identity) => {\n        if (continuous) {\n            if (identity.role !== process.env.FASTLINK_PREVIEW_RUNTIME_ROLE || identity.database !== \'postgres\'\n                || identity.schema !== \'public\' || identity.superuser || identity.bypass || identity.createRole\n                || identity.validUntil !== \'infinity\') throw Error(\'CONTINUOUS_ROLE_BINDING_REFUSED\');\n            return;\n        }')
change('main.js','    prepareFence.observeRoleLease(new Date(r.validUntil).getTime());','    if (!continuous) prepareFence.observeRoleLease(new Date(r.validUntil).getTime());')
change('main.js','until: process.env.B10_DEADLINE,','until: continuous ? \'CONTINUOUS_READONLY\' : process.env.B10_DEADLINE,')
p=d/'main.js';s=p.read_text();a=s.index('    const remaining = Date.parse(process.env.B10_DEADLINE');b=s.index('    armDeadline();',a)+len('    armDeadline();');s=s[:a]+'    if (!continuous) {\n'+s[a:b]+'\n    }'+s[b:];p.write_text(s)
change('b10-auth.js','    deadline() {','    deadline() {\n        if (continuousPreview(process.env)) return Number.POSITIVE_INFINITY;')
change('preview-private-bootstrap.cjs'," if(!Number.isFinite(deadline)||deadline<=Date.now()||deadline>Date.now()+32*24*3600000)"," if(!continuousPreview(process.env)&&(!Number.isFinite(deadline)||deadline<=Date.now()||deadline>Date.now()+32*24*3600000))")
change('preview-profile.js','  if (!Number.isFinite(deadline) || deadline <= Date.now() || deadline > Date.now() + 32 * 24 * 36e5)','  if (!continuousPreview(env) && (!Number.isFinite(deadline) || deadline <= Date.now() || deadline > Date.now() + 32 * 24 * 36e5))')
change('preparation-fence.js','function preparationFence(env, clock, expire) {','function preparationFence(env, clock, expire) {\n    if (continuousPreview(env)) return { clear() {}, observeRoleLease() {}, monthBound() { return false; }, deadline: null };')
change('b17-runtime-budget.js','function budgetDecision(now, start, stop, previous, current, baseline, allowance) {','function budgetDecision(now, start, stop, previous, current, baseline, allowance, continuous = false) {')
change('b17-runtime-budget.js','    if (![now, start, stop].every(Number.isFinite) || stop <= start || stop - start > 33 * 24 * 3_600_000\n        || now < start || current < previous || current < baseline || allowance <= 0n','    if ((!continuous && (![now, start, stop].every(Number.isFinite) || stop <= start || stop - start > 33 * 24 * 3_600_000 || now < start))\n        || current < previous || current < baseline || allowance <= 0n')
change('b17-runtime-budget.js','    if (now >= stop)','    if (!continuous && now >= stop)')
change('b17-runtime-budget.js','function startWindowBudget(env, shutdown) {','function startWindowBudget(env, shutdown) {\n    const continuous = continuousPreview(env);')
change('b17-runtime-budget.js','    if (!Number.isFinite(retention) || stop > retention)','    if (!continuous && (!Number.isFinite(retention) || stop > retention))')
change('b17-runtime-budget.js','baseline, allowance);','baseline, allowance, continuous);',2)
# Only the fixed Admin hostname is allowed to remove the outer Access and preview expiry layer.
p=r/'frontend/worker.js';s=p.read_text()
helper='''function continuousAdmin(env, origin) {
  return env.FASTLINK_PREVIEW_LIFECYCLE === "CONTINUOUS_READONLY_20261025"
    && env.FASTLINK_ADMIN_PREVIEW_ACCESS_MODE === "BUSINESS_LOGIN_ONLY"
    && env.FASTLINK_PREVIEW_DEPLOYMENT_PROFILE === "B17_READONLY_MONTH_V1"
    && env.FASTLINK_PREVIEW_STATUS === "OWNER_APPROVED"
    && origin === "https://endpoint-782090ea.example.invalid";
}
'''
s=helper+s
s=s.replace('  if (env.FASTLINK_PREVIEW_DEPLOYMENT_PROFILE !== "B17_READONLY_MONTH_V1") return null;','  if (continuousAdmin(env, new URL(request.url).origin)) return null;\n  if (env.FASTLINK_PREVIEW_DEPLOYMENT_PROFILE !== "B17_READONLY_MONTH_V1") return null;',1)
s=s.replace('  const expiry = Date.parse(required(env, "FASTLINK_PREVIEW_EXPIRES_AT"));','  const businessLoginOnly = continuousAdmin(env, origin);\n  const expiry = businessLoginOnly ? null : Date.parse(required(env, "FASTLINK_PREVIEW_EXPIRES_AT"));',1)
s=s.replace('  if (!Number.isFinite(expiry) || expiry <= Date.now() || (env.FASTLINK_PREVIEW_DEPLOYMENT_PROFILE === "B17_READONLY_MONTH_V1" ? expiry !== Date.parse(String(env.B17_RETENTION_UNTIL_UTC)) : expiry > Date.now() + 24 * 36e5)) throw Error("PREVIEW_EXPIRED");','  if (!businessLoginOnly && (!Number.isFinite(expiry) || expiry <= Date.now() || (env.FASTLINK_PREVIEW_DEPLOYMENT_PROFILE === "B17_READONLY_MONTH_V1" ? expiry !== Date.parse(String(env.B17_RETENTION_UNTIL_UTC)) : expiry > Date.now() + 24 * 36e5))) throw Error("PREVIEW_EXPIRED");',1)
s=s.replace('return { backend, buildSha, snapshot, candidate, proof, issuer, audience:', 'return { backend, buildSha, snapshot, candidate, proof, issuer, businessLoginOnly, audience:',1)
s=s.replace('  const jwt = request.headers.get("cf-access-jwt-assertion");','  if (binding.businessLoginOnly) return binding;\n  const jwt = request.headers.get("cf-access-jwt-assertion");',1)
p.write_text(s)
print('CONTINUOUS_CODE_CANDIDATES_WRITTEN_NOT_EXECUTED')
