import {randomUUID} from 'node:crypto';
import {defaults,settings} from '../dist/packages/config.js';
import {Sandbox,imageId} from '../dist/packages/sandbox.js';

const policy=settings();
const sandbox=new Sandbox(randomUUID(),await imageId(policy.image),policy.entry,defaults(policy));
const result=await sandbox.testSuite('examples/ecommerce');
console.log(result.output);
if(!result.passed) process.exitCode=1;
