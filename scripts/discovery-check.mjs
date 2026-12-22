import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {Sandbox,imageId} from '../dist/packages/sandbox.js'
import {settings,defaults} from '../dist/packages/config.js'
const p=settings()
const box=new Sandbox(randomUUID(),await imageId(p.image),p.entry,defaults(p))
const result=await box.discover('examples/ecommerce','examples/ecommerce/stable',[
 {file:'src/checkout.mjs',name:'discounted',min:0,max:9999,args:['NIGHT10']},
 {file:'src/checkout.mjs',name:'validQuantity',min:-10,max:100,args:[]}
])
assert.equal(result.findings.length,2)
assert.equal(JSON.parse(result.findings[0].evidence).args[0],5000)
assert.equal(JSON.parse(result.findings[1].evidence).args[0],6)
console.log(result)
