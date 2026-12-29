import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
const blocked = () => ({name:'b7-prerequisite-boundary',configureServer(server) {
 server.middlewares.use((req,res,next) => {
  if(!req.url?.startsWith('/api')) return next()
  const target=req.url.split('?',1)[0]
  const allowed=(req.method==='POST'&&/^\/api\/admin\/auth\/(login|logout)$/.test(target))||
   (req.method==='GET'&&(/^\/api\/admin\/auth\/me$/.test(target)||/^\/api\/admin\/tenants\/[A-Za-z0-9_-]{2,128}\/wallet\/transactions$/.test(target)||/^\/api\/health(?:\/readiness)?$/.test(target)))
  res.statusCode=allowed?503:403
  res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store')
  res.end(JSON.stringify({statusCode:res.statusCode,code:allowed?'B7_DATABASE_PREREQUISITES_BLOCKED':'B7_ROUTE_BLOCKED',message:allowed?'管理员服务暂不可用，请联系项目负责人。':'Request unavailable'}))
 })
}})
export default defineConfig({base:'/',plugins:[react(),blocked()],
 cacheDir:path.resolve(import.meta.dirname,'../vite-cache'),
 server:{host:'127.0.0.1',port:5177,strictPort:true,hmr:false,open:false,cors:false,
  headers:{'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'"},
  fs:{strict:true,allow:[path.resolve(import.meta.dirname),'/__FASTLINK_LOCAL_ONLY__/Developer/FastLink/fastlik-Admin/node_modules'],deny:['.env*','**/.git/**','**/private*/**','**/backend/**']},
  proxy:{'/api':{target:'http://127.0.0.1:4317',changeOrigin:false,ws:false}}},
 preview:{host:'127.0.0.1',port:5177,strictPort:true},logLevel:'warn'})
