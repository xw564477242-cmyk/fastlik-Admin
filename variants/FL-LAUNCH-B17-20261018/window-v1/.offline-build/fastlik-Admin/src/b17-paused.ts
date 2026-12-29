// Called only AFTER the existing Access signature/audience/owner verification.
export function windowResponse(request: Request, env: Record<string, unknown>, now = Date.now()) {
  if (env.FASTLINK_PREVIEW_DEPLOYMENT_PROFILE !== 'B17_READONLY_WINDOW_V1') return null;
  const retention = Date.parse(String(env.B17_RETENTION_UNTIL_UTC));
  const open = Date.parse(String(env.B17_WINDOW_OPEN_UTC)), close = Date.parse(String(env.B17_WINDOW_CLOSE_UTC));
  const qualifyUntil = Date.parse(String(env.B17_QUALIFY_UNTIL_UTC));
  const paidStart = Date.parse(String(env.B17_PAID_START_UTC));
  const paidStop = Date.parse(String(env.B17_PAID_STOP_UTC));
  const preparing = env.B17_WINDOW_PHASE === 'QUALIFYING' && Number.isFinite(qualifyUntil)
    && Number.isFinite(paidStart) && Number.isFinite(paidStop) && now >= paidStart
    && now < qualifyUntil && qualifyUntil <= paidStop && paidStop <= retention;
  const valid = Number.isFinite(retention) && now < retention;
  const active = valid && (preparing || env.B17_WINDOW_PHASE === 'OPEN' && Number.isFinite(open) && Number.isFinite(close)
    && close - open === 3_600_000 && close <= paidStop && paidStop <= retention && now >= open && now < close);
  if (active) return null;
  const api = /^\/api(?:\/|$)/.test(new URL(request.url).pathname);
  const headers = {'cache-control':'no-store','x-fastlink-data-state':'PAUSED'};
  if (api) return Response.json({code:'B17_DATA_PAUSED',message:'数据服务已暂停'}, {status:503,headers});
  return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>FastLink 预览</title><main><h1>数据服务已暂停</h1><p>预览地址仍保留。本次查看窗口尚未开始或已经结束，当前未展示实时业务数据。</p><p>后续窗口按需开启；请在获知新窗口后重新打开此地址。</p></main></html>',
    {status:200,headers:{...headers,'content-type':'text/html; charset=utf-8',
      'content-security-policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"}});
}
