import { describe, it, expect } from 'vitest';
import DrawList from './drawList';
import { identity } from '../../../core/math/mathHelpers';

describe('DrawList', () => {
    it('copies a reused scratch matrix, so each draw keeps its own value', () => {
        // How renderBoundaryWireframe draws walls: one transform, rewritten per wall
        const list = new DrawList(4);
        const scratch = identity();
        const color = { x: 1, y: 0, z: 0 };

        scratch.elements[12] = 5;
        list.pushMesh('wall', scratch, color, true);
        scratch.elements[12] = -5;
        color.x = 0.5;
        list.pushMesh('wall', scratch, color, true);

        expect(list.get(0).matrix.elements[12]).toBe(5);
        expect(list.get(0).color.x).toBe(1);
        expect(list.get(1).matrix.elements[12]).toBe(-5);
        expect(list.get(1).color.x).toBe(0.5);
    });

    it('keeps call order across kinds', () => {
        // scene_2d draws meshes, then clears over them, then the screen quad
        const list = new DrawList(4);
        const m = identity();
        list.pushMesh('floor', m, { x: 1, y: 1, z: 1 }, false);
        list.pushClear(1, 0.41, 0.71, 0.5);
        list.pushScreenQuad('sprite', m);
        list.pushTexturedQuad('billboard', m, { x: 0, y: 0, z: 1 });

        expect(list.size()).toBe(4);
        expect(list.get(0).kind).toBe('mesh');
        expect(list.get(1).kind).toBe('clear');
        expect(list.get(1).alpha).toBe(0.5);
        expect(list.get(2).kind).toBe('screenQuad');
        expect(list.get(3).kind).toBe('texturedQuad');
        expect(list.get(3).normal.z).toBe(1);
    });

    it('copies a fill\'s rect and color, so reused scratch values don\'t change it', () => {
        const list = new DrawList(2);
        const rect = {
            x: 1, y: 2, width: 3, height: 4,
        };
        const color = { x: 0.15, y: 0.15, z: 0.15 };

        list.pushFillRect(rect, color);
        rect.x = 99;
        color.x = 1;

        expect(list.get(0).kind).toBe('fillRect');
        expect(list.get(0).rect).toEqual({
            x: 1, y: 2, width: 3, height: 4,
        });
        expect(list.get(0).color.x).toBe(0.15);
    });

    it('copies a clip\'s rect, so reused scratch values don\'t change it', () => {
        const list = new DrawList(2);
        const rect = {
            x: 1, y: 2, width: 3, height: 4,
        };

        list.pushClip(rect);
        rect.x = 99;

        expect(list.size()).toBe(1);
        expect(list.get(0).kind).toBe('clip');
        expect(list.get(0).rect).toEqual({
            x: 1, y: 2, width: 3, height: 4,
        });
    });

    it('reuses pooled commands after reset, and grows past capacity', () => {
        const list = new DrawList(1);
        const m = identity();
        list.pushMesh('a', m, { x: 0, y: 0, z: 0 }, false);
        const first = list.get(0);

        list.reset();
        expect(list.size()).toBe(0);
        list.pushMesh('b', m, { x: 0, y: 0, z: 0 }, false);
        expect(list.get(0)).toBe(first);
        expect(list.get(0).id).toBe('b');

        list.pushMesh('c', m, { x: 0, y: 0, z: 0 }, false);
        expect(list.size()).toBe(2);
        expect(list.get(1).id).toBe('c');
    });
});
