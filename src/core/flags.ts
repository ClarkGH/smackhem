import type { FlagId, Flags } from '../types/common';

export const hasFlag = (flags: Readonly<Flags>, id: FlagId): boolean => flags[id] === true;

export const setFlag = (flags: Flags, id: FlagId): void => {
    // eslint-disable-next-line no-param-reassign
    flags[id] = true;
};

// Deletes rather than writing false, so "not set" has one form
export const clearFlag = (flags: Flags, id: FlagId): void => {
    // eslint-disable-next-line no-param-reassign
    delete flags[id];
};
