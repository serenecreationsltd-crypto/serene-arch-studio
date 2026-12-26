import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
const DB={
  prepare:q=>({bind:(...args)=>({
      first:()=>db.prepare(q).get(...args),
      all:()=>({results:db.prepare(q).all(...args)}),
      run:()=>db.prepare(q).run(...args)
    })}),
  batch:rows=>{
    db.exec('BEGIN')
    try{rows.forEach(r=>r.run());db.exec('COMMIT')}
    catch(e){db.exec('ROLLBACK');throw e}
  }}
const IDENTITY={fetch:(_,opts)=>{
    const uid=opts.headers.Authorization.slice(7)
    return Response.json({uid,tenderEditor:uid==='editor'},{status:uid==='bad'?401:200})
  }}
globalThis.fetch=()=>{throw Error('No network allowed')}
async function call(path,body,uid='client',status=200,env={DB,IDENTITY}){
  const raw=body?JSON.stringify(body):undefined
  const req=new Request('https://preview.invalid/'+path,{method:body?'POST':'GET',body:raw,headers:{
      Authorization:'Bearer '+uid,'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(raw||'')),'Idempotency-Key':'one'}})
  const res=await worker.fetch(req,env)
  assert.equal(res.status,status,path)
  return res.json()
}
await call('jobs',null,'client',503,{})
await call('jobs',null,'bad',401)
const client={role:'client',name:'Client A'}
await call('register',client)
await call('register',client)
assert.equal((await call('jobs')).length,1)
await call('register',{...client,name:'Changed'},'client',409)
const pro={role:'professional',name:'Engineer B',qualification:'BSc Civil Engineering',approved:true,email:'hidden@example.invalid'}
await call('register',{...pro,name:'x@y.com'},'pro',400)
await call('register',pro,'pro')
assert.deepEqual(await call('professionals'),[])
const brief={brief:'House in Mukono',preferred:'pro'}
await call('briefs',brief,'client',400)
db.exec("UPDATE profiles SET approved=1 WHERE uid='pro'")
assert.deepEqual(await call('professionals'),[{uid:'pro',name:pro.name,qualification:pro.qualification}])
await call('briefs',brief,'pro',403)
await call('briefs',brief,'client',202)
assert.equal((await call('jobs',null,'pro')).length,1)
const item={url:'https://example.invalid/tender',title:'Sample',closes:Date.now()+86400000}
await call('tenders',{items:[item]},'client',403)
await call('tenders',{items:[item,{...item,closes:1}]},'editor',400)
assert.deepEqual(await call('tenders'),[])
await call('tenders',{items:[item,item]},'editor')
assert.equal((await call('tenders')).length,1)
const line={item:'Concrete',unit:'m3',quantity:2.5,rate:300000}
assert.equal((await call('boq',{lines:[line]})).total,750000)
await call('boq',{lines:[{...line,rate:-1}]},'client',400)
db.exec("INSERT INTO offers VALUES('demo',75000,1)")
const pay=()=>call('checkout',{sku:'demo',amount:1,paid:true},'client',202)
const intent=await pay()
assert.equal(intent.amount,75000)
assert.equal(intent.paid,false)
assert.equal(intent.id,(await pay()).id)
const render={sourceKey:'fixture',style:'modern',environment:'garden',material:'brick'}
await call('renders',render,'client',202)
await call('renders',{...render,style:'traditional'},'client',409)
assert.equal((await call('jobs')).length,4)
console.log('PASS: preview routes, permissions, isolation, validation and retries')
