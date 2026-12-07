#!/usr/bin/env node
import { inspectDreamTakeoverState, runDreamTakeover } from '../src/dream-takeover.mjs';

const args = new Set(process.argv.slice(2));
if (args.has('--status')) {
  console.log(JSON.stringify(inspectDreamTakeoverState(), null, 2));
  process.exit(0);
}

const force = args.has('--force');
const trigger = force ? 'manual' : 'auto';
const res = await runDreamTakeover({ trigger, force, logger: console });
console.log(JSON.stringify(res, null, 2));
if (!res.ok && !res.skipped) process.exit(1);
