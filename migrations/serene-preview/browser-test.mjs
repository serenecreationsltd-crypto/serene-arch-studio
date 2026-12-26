import {Miniflare} from 'miniflare'
import {readFileSync} from 'node:fs'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import assert from 'node:assert/strict'
const {publicKey,privateKey}=await generateKeyPair('RS256',{extractable:true})
const jwk={...await exportJWK(publicKey),kid:'test',alg:'RS256'}
const now=Math.floor(Date.now()/1000)
const issue=async (sub,tenderEditor=false)=>new SignJWT({iss:'https://securetoken.google.com/serene-arch-studio',aud:'serene-arch-studio',sub,tenderEditor,iat:now,exp:now+300,auth_time:now,email_verified:true,serenePreview:true}).setProtectedHeader({alg:'RS256',kid:'test'}).sign(privateKey)
const mf=new Miniflare({workers:[{name:'gateway',modules:true,script:readFileSync('gateway.mjs','utf8'),compatibilityDate:'2025-09-01',serviceBindings:{SERENE_PREVIEW:'backend'}},{name:'backend',modules:true,script:readFileSync('.local-test/entry.js','utf8'),compatibilityDate:'2025-09-01',d1Databases:['DB'],outboundService:request=>{
  assert.equal(request.url,'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
  return Response.json({keys:[jwk]})
}}]})
import {chromium} from 'playwright-core'
import {checkPesapalSandbox,renderPayload} from './sandbox.mjs'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true})
try{
  const db=await mf.getD1Database('DB','backend')
  await db.exec(readFileSync('schema.sql','utf8'))
  await db.exec("INSERT INTO offers VALUES('consultation',75000,1)")
  const identities={client:await issue('client'),engineer:await issue('engineer'),editor:await issue('editor',true)}
  const root='https://preview.invalid/api/preview/'
  assert.equal((await mf.dispatchFetch(root+'jobs')).status,401)
  assert.equal((await mf.dispatchFetch(root+'unknown')).status,404)
  assert.equal((await mf.dispatchFetch(root+'jobs',{headers:{Origin:'https://other.invalid'}})).status,403)
  assert.equal((await mf.dispatchFetch(root+'jobs',{headers:{Authorization:'Bearer wrong'}})).status,401)
  const page=await browser.newPage()
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin!=='https://preview.invalid')return route.abort()
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<title>Serene integration test</title>'})
    if(url.pathname==='/client.mjs')return route.fulfill({contentType:'text/javascript',body:readFileSync('client.mjs','utf8')})
    if(!url.pathname.startsWith('/api/preview/'))return route.abort()
    const result=await mf.dispatchFetch(url.href,{
      method:req.method(),headers:req.headers(),body:req.postData()||undefined
    })
    await route.fulfill({status:result.status,contentType:'application/json',body:await result.text()})
  })
  await page.goto('https://preview.invalid/')
  await page.evaluate(async ids=>{
    const {stagingClient}=await import('/client.mjs')
    for(const [name,token] of Object.entries(ids))window[name+'Api']=stagingClient(()=>token)
    await clientApi.register({name:'Sample client',role:'client'})
    await engineerApi.register({role:'professional',name:'Sample engineer',qualification:'Civil engineering'})
  },identities)
  assert.deepEqual(await page.evaluate(()=>clientApi.professionals()),[])
  await db.exec("UPDATE profiles SET approved=1 WHERE uid='engineer'")
  const item={title:'Sample tender',url:'https://example.invalid/tender',closes:Date.now()+86400000}
  await assert.rejects(page.evaluate(t=>clientApi.importTenders([t]),item),/Restricted/)
  const result=await page.evaluate(async t=>{
    await editorApi.importTenders([t,t])
    const [pro]=await clientApi.professionals()
    await clientApi.requestProfessional('Site supervision',pro.uid,'brief1')
    const boq=await clientApi.calculate([{item:'Slab',quantity:2.5,unit:'m3',rate:300000}])
    const order=await clientApi.checkout('consultation','order1')
    await clientApi.checkout('consultation','order1')
    await clientApi.render({sourceKey:'sample',style:'modern',environment:'garden',material:'brick'},'view1')
    return {order,boq,tenders:await clientApi.tenders(),jobs:await clientApi.jobs(),other:await engineerApi.jobs()}
  },item)
  assert.equal(result.tenders.length,1)
  assert.equal(result.boq.total,750000)
  assert.equal(result.jobs.length,4)
  assert.equal(result.other.length,1)
  assert.equal(result.order.paid,false)
  assert.equal(result.order.amount,75000)
  const render=await db.prepare("SELECT * FROM jobs WHERE kind='render_request'").first()
  const asset={owner:'client',approved:true,previewURL:'https://example.invalid/fixture'}
  assert.equal((await renderPayload(render,()=>asset)).sourceURL,asset.previewURL)
  await assert.rejects(renderPayload(render,()=>({...asset,owner:'other'})))
  const order={reference:result.order.id,amount:result.order.amount,trackingId:crypto.randomUUID()}
  for(const [patch,expected] of [[{},'sandbox_confirmed'],[{amount:1},'mismatch'],[{currency:'KES'},'mismatch'],
    [{merchant_reference:'other'},'mismatch'],[{status_code:3},'reversed'],[{status_code:2},'failed'],
    [{status_code:0},'unverified'],[{confirmation_code:''},'unverified']]){
    const checked=await checkPesapalSandbox(order,'fixture',async url=>{
      assert.equal(url.hostname,'cybqa.pesapal.com')
      assert.equal(url.searchParams.get('orderTrackingId'),order.trackingId)
      return Response.json({merchant_reference:order.reference,currency:'UGX',amount:75000,status_code:1,confirmation_code:'demo',...patch})
    })
    assert.equal(checked.state,expected)
  }
  console.log('PASS Chromium → private gateway → local Worker → D1, two profiles, tender permissions, BOQ, brief, checkout, render ownership, eight simulated payment outcomes')
}finally{await browser.close();await mf.dispose()}
