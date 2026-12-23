import { VARIANTS, prepare } from './simulator.mjs';

for (const variant of VARIANTS) await prepare(variant);
