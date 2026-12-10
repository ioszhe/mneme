#!/usr/bin/env node
import { inspectDiaryTakeoverState, runDiaryTakeover } from '../src/diary-takeover.mjs';

const argv = process.argv.slice(2);
const args = new Set(argv);
const agentIdx = argv.indexOf('--agent');
const agentId = agentIdx >= 0 && argv[agentIdx + 1] ? argv[agentIdx + 1] : '';

if (args.has('--status')) {
  console.log(JSON.stringify(inspectDiaryTakeoverState(agentId ? { agentId } : undefined), null, 2));
  process.exit(0);
}

const force = args.has('--force');
const trigger = force ? 'manual' : 'auto';
const res = await runDiaryTakeover({ trigger, force, agentId, logger: console });
console.log(JSON.stringify(res, null, 2));
if (!res.ok && !res.skipped) process.exit(1);
