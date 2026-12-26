import {Miniflare} from 'miniflare'
import {readFileSync} from 'node:fs'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import assert from 'node:assert/strict'
const {publicKey,privateKey}=await generateKeyPair('RS256',{extractable:true})
const jwk={...await exportJWK(publicKey),kid:'test',alg:'RS256'}
const now=Math.floor(Date.now()/1000)
const token=await new SignJWT({iss:'https://securetoken.google.com/serene-arch-studio',aud:'serene-arch-studio',sub:'fixture',iat:now,exp:now+300,auth_time:now,email_verified:true,serenePreview:true}).setProtectedHeader({alg:'RS256',kid:'test'}).sign(privateKey)
const mf=new Miniflare({modules:true,script:readFileSync('.local-test/entry.js','utf8'),compatibilityDate:'2025-09-01',d1Databases:['DB'],outboundService:request=>{
  assert.equal(request.url,'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
  return Response.json({keys:[jwk]})
}})
try{
 const db=await mf.getD1Database('DB')
 await db.exec(readFileSync('schema.sql','utf8'))
 const post=()=>mf.dispatchFetch('https://example.invalid/api/preview/register',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({role:'client',name:'Fixture'})})
 assert.equal((await mf.dispatchFetch('https://example.invalid/jobs')).status,401)
 assert.equal((await mf.dispatchFetch("https://example.invalid/api/preview/jobs")).status,401)
 assert.equal((await mf.dispatchFetch("https://example.invalid/api/preview/unknown")).status,404)
 assert.equal((await mf.dispatchFetch("https://example.invalid/api/preview/jobs",{headers:{Origin:"https://wrong.invalid"}})).status,403)
 const responses=await Promise.all([post(),post(),post()])
 assert.deepEqual(responses.map(r=>r.status),[200,200,200])
 assert.equal((await db.prepare('SELECT count(*) AS n FROM jobs').first()).n,1)
 console.log('PASS workerd + D1 + mock JWKS + concurrent registration')
}finally{await mf.dispose()}
