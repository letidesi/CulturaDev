import type { WithSessionLock } from './api-client';

const lockName = 'culturadev:session';

export const withBrowserSessionLock: WithSessionLock = async (work) => {
  return globalThis.navigator?.locks
    ? globalThis.navigator.locks.request(lockName, () => work())
    : work();
};
