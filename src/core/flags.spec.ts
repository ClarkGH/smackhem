import { describe, it, expect } from 'vitest';
import type { Flags } from '../types/common';
import { clearFlag, hasFlag, setFlag } from './flags';

describe('flags', () => {
    it('reads a flag that was never set as not set', () => {
        expect(hasFlag({}, 'debug_home.has_key')).toBe(false);
    });

    it('reads a flag as set once it\'s set, and leaves the others alone', () => {
        const flags: Flags = {};

        setFlag(flags, 'debug_home.has_key');

        expect(hasFlag(flags, 'debug_home.has_key')).toBe(true);
        expect(hasFlag(flags, 'debug_home.unlocked')).toBe(false);
    });

    it('deletes a cleared flag, so a save never holds false', () => {
        const flags: Flags = {};
        setFlag(flags, 'debug_home.has_key');
        setFlag(flags, 'debug_home.unlocked');

        clearFlag(flags, 'debug_home.has_key');

        expect(hasFlag(flags, 'debug_home.has_key')).toBe(false);
        expect(JSON.stringify(flags)).toBe('{"debug_home.unlocked":true}');
    });

    it('does nothing when clearing a flag that isn\'t set', () => {
        const flags: Flags = {};
        setFlag(flags, 'debug_home.unlocked');

        clearFlag(flags, 'debug_home.has_key');

        expect(flags).toEqual({ 'debug_home.unlocked': true });
    });

    it('stays set when set twice', () => {
        const flags: Flags = {};

        setFlag(flags, 'debug_home.has_key');
        setFlag(flags, 'debug_home.has_key');

        expect(flags).toEqual({ 'debug_home.has_key': true });
    });
});
