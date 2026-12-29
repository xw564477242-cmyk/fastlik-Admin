export function launchAdminRequestAllowed(path: string, method = 'GET'): boolean {
 if(method==='POST')return path==='/admin/auth/login'||path==='/admin/auth/logout';
 if(method!=='GET')return false;
 if(path==='/admin/auth/me')return true;
 const [p,q,extra]=path.split('?');if(extra!==undefined||p.includes('%')||p.includes('..')||p.includes('//'))return false;
 const match=/^\/admin\/tenants\/[A-Za-z0-9_-]{2,128}\/settlement\/(liquidity|reconciliation|trial-balance|daily-closing)$/.exec(p);if(!match)return false;
 const params=new URLSearchParams(q??'');const seen=new Set<string>();
 for(const[k,v]of params){if(seen.has(k)||!['environment',...(match[1]==='daily-closing'?['businessDate']:[])].includes(k)||v.length>32)return false;seen.add(k);}
 if(params.get('environment')!=='TEST')return false;
 const d=params.get('businessDate');return d===null||/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'));
}
