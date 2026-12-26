import {createRemoteJWKSet,jwtVerify} from 'jose'
import app from './worker.mjs'
const project='serene-arch-studio'
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
export async function verify(token,resolver=keys){
  const {payload:p}=await jwtVerify(token,resolver,{
    algorithms:['RS256'],audience:project,issuer:'https://securetoken.google.com/'+project,
    requiredClaims:['sub','exp','iat','auth_time']
  })
  const now=Math.floor(Date.now()/1000)
  if(p.aud!==project||typeof p.sub!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(p.sub)||
    !Number.isInteger(p.iat)||p.iat>now||!Number.isInteger(p.auth_time)||p.auth_time>p.iat||
    p.email_verified!==true||p.serenePreview!==true) throw Error('Invalid staging identity')
  return {uid:p.sub,tenderEditor:p.tenderEditor===true}
}
const IDENTITY={async fetch(_,options){
  try{return Response.json(await verify(options.headers.Authorization.slice(7)))}
  catch{return new Response(null,{status:401})}
}}
export default {fetch(request,env){return app.fetch(request,{DB:env.DB,IDENTITY})}}
