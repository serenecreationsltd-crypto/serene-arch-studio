// Preview only. No public identity headers, external dispatch or payment completion.
const fail=(status,error)=>{throw {status,error}}
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
function field(v,max=100){
  if(typeof v!=='string'||!v.trim()||v.length>max)fail(400,'Invalid field')
  return v.trim()
}
function key(v){
  if(!/^[A-Za-z0-9_-]{1,100}$/.test(field(v)))fail(400,'Invalid identifier')
  return v
}
function publicLabel(v){
  v=field(v)
  if(/@|https?:|www\.|\d(?:[\s().+-]*\d){6}/i.test(v))fail(400,'Remove contact details')
  return v
}
export default {async fetch(req,env){
    try{
      const path=new URL(req.url).pathname
      if(path==='/health')return reply({mode:'preview',dispatch:false})
      if(!env.DB||!env.IDENTITY)fail(503,'Preview bindings missing')
      const auth=req.headers.get('Authorization')
      if(!auth?.startsWith('Bearer '))fail(401,'Sign in')
      const identity=await env.IDENTITY.fetch('https://identity.internal/verify',{headers:{Authorization:auth}})
      if(!identity.ok)fail(401,'Invalid session')
      const actor=await identity.json(),uid=key(actor.uid)
      const sql=(q,...args)=>env.DB.prepare(q).bind(...args)
      if(req.method==='GET'){
        if(path==='/professionals')return reply((await sql("SELECT uid,name,qualification FROM profiles WHERE approved=1 AND role='professional' ORDER BY name LIMIT 100").all()).results)
        if(path==='/tenders')return reply((await sql('SELECT * FROM tenders WHERE closes>? ORDER BY closes LIMIT 100',Date.now()).all()).results)
        if(path==='/jobs')return reply((await sql('SELECT id,kind,state FROM jobs WHERE uid=? ORDER BY rowid DESC LIMIT 100',uid).all()).results)
        fail(404,'Unknown route')
      }
      if(req.method!=='POST')fail(405,'POST required')
      if(!req.headers.get('content-type')?.startsWith('application/json'))fail(415,'JSON required')
      if(!req.body)fail(400,'Missing body')
      const reader=req.body.getReader()
      const bytes=new Uint8Array(32768)
      let used=0,b
      for(;;){
        const {done,value}=await reader.read()
        if(done)break
        if(used+value.length>bytes.length){await reader.cancel();fail(413,'Request too large')}
        bytes.set(value,used)
        used+=value.length
      }
      try{b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,used)))}
      catch{fail(400,'Malformed JSON')}
      if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Invalid object')
      const job=(kind,ref,payload)=>sql('INSERT INTO jobs(id,uid,kind,ref,payload) VALUES(?,?,?,?,?) ON CONFLICT(uid,kind,ref) DO NOTHING',crypto.randomUUID(),uid,kind,ref,JSON.stringify(payload))
      if(path==='/register'){
        if(!['client','professional'].includes(b.role))fail(400,'Invalid role')
        const row=[uid,b.role,publicLabel(b.name),b.role==='professional'?publicLabel(b.qualification):null]
        await env.DB.batch([sql('INSERT OR IGNORE INTO profiles(uid,role,name,qualification) VALUES(?,?,?,?)',...row),job('welcome',uid,{uid})])
        const p=await sql('SELECT * FROM profiles WHERE uid=?',uid).first()
        if(JSON.stringify([uid,p.role,p.name,p.qualification])!==JSON.stringify(row))fail(409,'Profile exists')
        return reply({role:p.role,welcome:'queued',approved:!!p.approved})
      }
      if(path==='/tenders'){
        if(actor.tenderEditor!==true)fail(403,'Restricted')
        if(!Array.isArray(b.items)||!b.items.length||b.items.length>20)fail(400,'Expected 1–20 entries')
        const rows=b.items.map(t=>{
          if(!t||!URL.canParse(t.url)||!Number.isSafeInteger(t.closes)||t.closes<=Date.now())fail(400,'Invalid or expired tender')
          const u=new URL(field(t.url,1000))
          if(u.protocol!=='https:'||u.username||u.password)fail(400,'Invalid link')
          u.hash=''
          return sql('INSERT INTO tenders VALUES(?,?,?) ON CONFLICT(url) DO UPDATE SET title=excluded.title,closes=excluded.closes',u.href,field(t.title,200),t.closes)
        })
        await env.DB.batch(rows)
        return reply({processed:rows.length})
      }
      const profile=await sql('SELECT role FROM profiles WHERE uid=?',uid).first()
      if(!profile)fail(403,'Register first')
      if(path==='/boq'){
        if(!Array.isArray(b.lines)||!b.lines.length||b.lines.length>100)fail(400,'Expected 1–100 lines')
        let total=0
        const lines=b.lines.map(l=>{
          if(!l||!Number.isFinite(l.quantity)||l.quantity<=0||l.quantity>1e7||!Number.isSafeInteger(l.rate)||l.rate<0)fail(400,'Invalid quantity or UGX rate')
          const amount=Math.round(l.quantity*l.rate)
          total+=amount
          if(!Number.isSafeInteger(total))fail(400,'Total out of range')
          return {item:field(l.item),unit:field(l.unit,16),quantity:l.quantity,rate:l.rate,amount}
        })
        return reply({currency:'UGX',lines,total})
      }
      let data,kind
      if(path==='/briefs'){
        if(profile.role!=='client')fail(403,'Clients only')
        const preferred=b.preferred==null?null:key(b.preferred)
        if(preferred&&!await sql("SELECT uid FROM profiles WHERE uid=? AND role='professional' AND approved=1",preferred).first())fail(400,'Professional unavailable')
        kind='serene_review';data={preferred,brief:field(b.brief,2000)}
      }else if(path==='/checkout'){
        const offer=await sql('SELECT sku,amount FROM offers WHERE sku=? AND active=1',key(b.sku)).first()
        if(!offer)fail(404,'Offer unavailable')
        kind='pesapal_intent';data={...offer,currency:'UGX',paid:false}
      }else if(path==='/renders'){
        kind='render_request';data={uid,sourceKey:key(b.sourceKey),style:field(b.style),environment:field(b.environment),material:field(b.material)}
      }else fail(404,'Unknown route')
      const ref=key(req.headers.get('Idempotency-Key'))
      await job(kind,ref,data).run()
      const saved=await sql('SELECT * FROM jobs WHERE uid=? AND kind=? AND ref=?',uid,kind,ref).first()
      if(saved.payload!==JSON.stringify(data))fail(409,'Key already used')
      return reply({id:saved.id,state:saved.state,...(kind==='pesapal_intent'?data:{})},202)
    }catch(e){return e?.error&&Number.isInteger(e.status)?reply({error:e.error},e.status):reply({error:'Unavailable'},503)}
  }}
