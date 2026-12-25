import { phoneState } from '../../lib/phoneState';

export const ReadBulletins = phoneState<ReadonlySet<number>>('ReadBulletins', () => new Set());
