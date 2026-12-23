import { VARIANTS, prepare } from './simulator.mjs';

const failed = (await Promise.allSettled(VARIANTS.map(prepare))).filter(({ status }) => status === 'rejected');
for (const { reason } of failed) console.error(reason.message);
process.exit(failed.length ? 1 : 0);
