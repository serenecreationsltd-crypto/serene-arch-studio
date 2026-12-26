// Mount only in a private staging handler. No public upstream URL or cookie forwarding.
const routes=new Set(['GET jobs','GET professionals','GET tenders','POST register',
  'POST tenders','POST briefs','POST boq','POST checkout','POST renders'])
const deny=(status,error)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}})
export default {async fetch(request,env){
  const url=new URL(request.url)
  const path=url.pathname.slice('/api/preview/'.length)
  if(!url.pathname.startsWith('/api/preview/')||url.search||!routes.has(request.method+' '+path))
    return deny(404,'Unknown preview route')
  const origin=request.headers.get('Origin')
  if(origin&&origin!==url.origin)return deny(403,'Different origin')
  if(!env.SERENE_PREVIEW)return deny(503,'Private binding unavailable')
  const auth=request.headers.get('Authorization')
  if(!auth?.startsWith('Bearer '))return deny(401,'Sign in')
  const headers=new Headers({Authorization:auth})
  for(const name of ['Content-Type','Idempotency-Key']){
    if(request.headers.has(name))headers.set(name,request.headers.get(name))
  }
  const result=await env.SERENE_PREVIEW.fetch(new Request('https://private.invalid/'+path,{
    method:request.method,headers,body:request.body,redirect:'manual'
  }))
  if(!result.headers.get('Content-Type')?.startsWith('application/json')||result.status>=300&&result.status<400)
    return deny(502,'Unexpected response')
  return new Response(result.body,{status:result.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
}}
