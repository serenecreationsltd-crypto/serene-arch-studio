import {generateKeyPair,SignJWT} from 'jose'
import {verify} from './stage.mjs'
import assert from 'node:assert/strict'
const {publicKey,privateKey}=await generateKeyPair('RS256')
const now=Math.floor(Date.now()/1000)
const sign=(props={})=>new SignJWT({iss:'https://securetoken.google.com/serene-arch-studio',aud:'serene-arch-studio',email_verified:true,serenePreview:true,sub:'fixture',iat:now,auth_time:now,exp:now+300,...props}).setProtectedHeader({alg:'RS256',kid:'test'}).sign(privateKey)
assert.deepEqual(await verify(await sign(),publicKey),{uid:'fixture',tenderEditor:false})
for(const invalid of [{exp:now-1},{aud:'other'},{iss:'other'},{serenePreview:false},{email_verified:false},{auth_time:now+500}])await assert.rejects(verify(await sign(invalid),publicKey))
await assert.rejects(verify(await sign(),(await generateKeyPair('RS256')).publicKey))
console.log('PASS signed fixture and seven rejection checks')
