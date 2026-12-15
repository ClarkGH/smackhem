import type { FlagId, Flags } from '../types/common';

// An empty match always matches: that's the fallback state (1.6)
export interface FlagMatch {
    requires?: readonly FlagId[]; // all set
    excludes?: readonly FlagId[]; // none set
}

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

// Indexed loops, not .every: drawing and collision call this every frame (M-1)
export const matchesFlags = (flags: Readonly<Flags>, match: Readonly<FlagMatch>): boolean => {
    const { requires, excludes } = match;
    if (requires) {
        for (let i = 0; i < requires.length; i += 1) {
            if (!hasFlag(flags, requires[i])) return false;
        }
    }
    if (excludes) {
        for (let i = 0; i < excludes.length; i += 1) {
            if (hasFlag(flags, excludes[i])) return false;
        }
    }
    return true;
};
