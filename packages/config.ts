import {probe} from './discovery.js';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'zod';

const ref = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_./-]{0,120}$/).refine(x => !x.includes('..'));
export const options = z.object({
  stable: ref, candidate: ref, start: z.iso.datetime().default(() => new Date().toISOString()),
  checks: z.array(z.enum(['compatibility','replay','mutation','resilience','differential','unit'])).min(1).max(6),
  parallel: z.number().int().min(1).max(2), attempts: z.number().int().min(0).max(3).default(3),
  hours: z.number().min(0).max(12)
}).strict();
export type Options = z.infer<typeof options>;
const revision = z.string().regex(/^[a-f0-9]{40}$/);
const historicalCase = z.object({name:z.string().regex(/^[a-z0-9-]{1,64}$/),stable:revision,candidate:revision}).strict()
  .refine(item=>item.stable!==item.candidate,'Historical revisions must differ');
const history = z.array(historicalCase).max(30).default([]).refine(cases=>
  new Set(cases.map(item=>item.name)).size===cases.length &&
  new Set(cases.map(item=>item.candidate)).size===cases.length,'Historical cases must be unique');
export const sourcePath = z.string().regex(/^src\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:js|cjs|mjs|ts)$/).refine(x => !/(?:^|\/)(tests?|spec|__tests__)(\/|$)/i.test(x));
export const operator = options.extend({history,issuesRepo:z.string().regex(/^[\w.-]+\/[\w.-]+$/).optional(),exploration:z.object({batchSize:z.number().int().min(1).max(2000)}).strict().optional(),probes:z.array(probe).max(12).default([]),repository:z.string().min(1), image:z.string().regex(/^[a-z0-9][a-zA-Z0-9._/:@-]+$/),entry:ref,editable:z.array(sourcePath).max(12)});
export type Operator = z.infer<typeof operator>;
export function settings() {
  return operator.parse(parse(readFileSync(process.env.NIGHTGUARD_CONFIG || 'nightguard.config.yaml','utf8')));
}
export function defaults(config:Operator) {
  const {stable,candidate,checks,parallel,attempts,hours,start}=config;
  return {stable,candidate,checks,parallel,attempts,hours,start};
}
export function validate(config:Options, policy:Operator) {
  if(config.checks.includes('differential')&&!policy.probes.length)throw Error('No approved probes');
  if (config.attempts > policy.attempts || (config.attempts && !policy.editable.length) || config.parallel > policy.parallel || config.checks.some(x=>!policy.checks.includes(x))) throw Error('Outside operator policy');
  return config;
}
