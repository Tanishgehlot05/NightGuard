import {coordinate} from '../dist/packages/omega.js'
import {fresh,Journal} from '../dist/packages/journal.js'
import {settings,defaults} from '../dist/packages/config.js'
import {balance} from '../dist/packages/subscription.js'
import assert from 'node:assert/strict'
assert.equal(process.env.OMEGA_TIRION,'1')
const p=settings(),r=fresh(defaults(p),p)
const j=new Journal(null,r)
j.save=async()=>{}
const tasks=Object.entries({intelligence:{count:2},plan:{},diagnosis:{errors:3,warnings:0},triage:{}}).map(([id,data])=>({id,execute:async()=>data}))
try{await coordinate(j,tasks)}finally{console.log(r.results,await balance())}
assert.ok(r.results.plan.choice && r.results.triage.choice)
