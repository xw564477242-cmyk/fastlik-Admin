import { windowResponse } from './b17-paused';
import { previewAccess, previewProxy, type PreviewEnv } from './preview-gateway';
import { diagnosticContext, tracedRequest, completeResponse, failureResponse } from './safe-preview-diagnostics.mjs';
type Env=PreviewEnv&{ASSETS:{fetch:(request:Request)=>Promise<Response>}};
export default {
  async fetch(request:Request,env:Env) {
    const context=diagnosticContext(request);
    try {
      const binding=await previewAccess(request,env),url=new URL(request.url);
      context.stage='WINDOW';const paused=windowResponse(request,env);if(paused)return completeResponse(paused,context);
      if(url.pathname==='/api'||url.pathname.startsWith('/api/')) {
        context.stage='UPSTREAM';return completeResponse(await previewProxy(tracedRequest(request,context),binding),context);
      }
      if(url.pathname==='/runtime-config.js') {
        context.stage='CONFIG';return completeResponse(new Response('window.__FASTLINK_RUNTIME__ = Object.freeze('+JSON.stringify({environment:'TEST',apiUrl:'/api',buildSha:binding.buildSha})+');',{headers:{'content-type':'application/javascript','cache-control':'no-store'}}),context);
      }
      if(url.pathname==='/healthz') {
        context.stage='HEALTH';return completeResponse(Response.json({status:'liveness',candidateId:binding.candidate,sourceCommit:binding.buildSha,sourceSnapshot:binding.snapshot,deploymentId:null,Gate1:'NOT_PASSED',wholeProjectReady:false}),context);
      }
      context.stage='ASSET';return completeResponse(await env.ASSETS.fetch(request),context);
    } catch(error) {return failureResponse(error,context);}
  }
};
