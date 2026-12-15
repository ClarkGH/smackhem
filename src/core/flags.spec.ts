import { describe, it, expect } from 'vitest';
import type { Flags } from '../types/common';
import {
    clearFlag, hasFlag, matchesFlags, setFlag,
} from './flags';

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

describe('matchesFlags', () => {
    it('always matches an empty match, set flags or not', () => {
        expect(matchesFlags({}, {})).toBe(true);
        expect(matchesFlags({ 'debug_home.has_key': true }, {})).toBe(true);
    });

    it('needs every required flag set', () => {
        const match = { requires: ['debug_home.has_key', 'debug_home.unlocked'] } as const;

        expect(matchesFlags({ 'debug_home.has_key': true }, match)).toBe(false);
        expect(matchesFlags({ 'debug_home.has_key': true, 'debug_home.unlocked': true }, match)).toBe(true);
    });

    it('needs every excluded flag unset', () => {
        const match = { excludes: ['debug_home.has_key', 'debug_home.unlocked'] } as const;

        expect(matchesFlags({}, match)).toBe(true);
        expect(matchesFlags({ 'debug_home.unlocked': true }, match)).toBe(false);
    });

    it('needs both halves when a match has both', () => {
        const match = { requires: ['debug_home.has_key'], excludes: ['debug_home.unlocked'] } as const;

        expect(matchesFlags({ 'debug_home.has_key': true }, match)).toBe(true);
        expect(matchesFlags({ 'debug_home.has_key': true, 'debug_home.unlocked': true }, match)).toBe(false);
        expect(matchesFlags({}, match)).toBe(false);
    });
});
