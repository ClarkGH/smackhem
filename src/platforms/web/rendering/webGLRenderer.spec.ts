import {
    describe, it, expect, vi,
} from 'vitest';
import WebGLRenderer from './webGLRenderer';
import type { Mat4 } from '../../../types/common';
import { identity, orthographic } from '../../../core/math/mathHelpers';
import { createFakeWebGL, type FakeWebGL } from '../../../testing/fakeWebGL';

// A frame as the render system drives it, with these meshes and nothing else.
// The camera is set after beginFrame, as RenderSystem does
const drawFrame = (renderer: WebGLRenderer, draw: () => void, viewProj: Mat4 = identity()): void => {
    renderer.beginFrame();
    renderer.setViewProjection(viewProj);
    draw();
    renderer.endFrame();
};

// Whether the scissor test was on at each call to name, replaying every enable and disable recorded so far.
// Calls must not be cleared between the frames being compared, or a scissor left on goes unseen.
const scissorAt = (fake: FakeWebGL, name: string): boolean[] => {
    let on = false;
    const states: boolean[] = [];
    fake.calls.forEach((call) => {
        if (call.args[0] === fake.gl.SCISSOR_TEST && (call.name === 'enable' || call.name === 'disable')) on = call.name === 'enable';
        if (call.name === name) states.push(on);
    });
    return states;
};

// The rect the scissor was last set to, in GL's pixels
const lastScissor = (fake: FakeWebGL): unknown[] | undefined => fake.calls.filter((call) => call.name === 'scissor').at(-1)?.args;

// The scene's projection: 800 x 600 logical units, y down
const SCENE_ORTHO = orthographic(0, 800, 600, 0, 0.1, 100);

describe('WebGLRenderer on a fake GL context', () => {
    it('sets itself up without a real GPU', () => {
        const fake = createFakeWebGL();

        expect(() => new WebGLRenderer(fake.canvas)).not.toThrow();
        expect(fake.count('linkProgram')).toBeGreaterThan(0);
    });

    it('says in plain words when the browser has no WebGL 2, the error screen shows it to the player', () => {
        const canvas = { getContext: () => null } as unknown as HTMLCanvasElement;

        expect(() => new WebGLRenderer(canvas)).toThrow('The game needs WebGL 2, which this browser doesn\'t support or has turned off.');
    });

    it('makes meshes on a plain http page, where browsers leave out crypto.randomUUID', () => {
        vi.stubGlobal('crypto', {});
        const renderer = new WebGLRenderer(createFakeWebGL().canvas);

        const meshes = [
            renderer.createPlaneMesh(1),
            renderer.createCubeMesh(1),
            renderer.createCubeMesh(2),
            renderer.createPyramidMesh(1),
        ];

        expect(new Set(meshes.map((mesh) => mesh.id)).size).toBe(meshes.length);
        // Same shape and size, same mesh
        expect(renderer.createCubeMesh(1)).toBe(meshes[1]);
    });

    it('draws each mesh once, in its own color', () => {
        const fake = createFakeWebGL();
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);

        // The sky pass draws too, so measure against a frame with no meshes
        drawFrame(renderer, () => {});
        const emptyFrameDraws = fake.count('drawArrays');
        fake.calls.length = 0;

        drawFrame(renderer, () => {
            renderer.drawMesh(cube, identity(), { x: 1, y: 0, z: 0 });
            renderer.drawMesh(cube, identity(), { x: 0, y: 0, z: 1 });
        });

        expect(fake.count('drawArrays')).toBe(emptyFrameDraws + 2);
        expect(fake.sentTo('u_color').map((call) => call.args.slice(1))).toEqual([[1, 0, 0], [0, 0, 1]]);
    });

    it('sends frame-wide lighting to the lit program once per frame, not once per mesh', () => {
        const fake = createFakeWebGL();
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);
        const lit = fake.programWith('u_isLightSource');
        renderer.setCelestialLighting(
            { direction: { x: 0, y: 1, z: 0 }, color: { x: 1, y: 1, z: 1 } },
            { direction: { x: 0, y: -1, z: 0 }, color: { x: 0, y: 0, z: 0 } },
        );
        fake.calls.length = 0;

        drawFrame(renderer, () => {
            renderer.drawMesh(cube, identity(), { x: 1, y: 0, z: 0 });
            renderer.drawMesh(cube, identity(), { x: 0, y: 1, z: 0 });
            renderer.drawMesh(cube, identity(), { x: 0, y: 0, z: 1 });
        });

        expect(fake.sentTo('u_sunDirection', lit).map((call) => call.args.slice(1))).toEqual([[0, 1, 0]]);
        expect(fake.sentTo('u_viewProj', lit)).toHaveLength(1);
        expect(fake.sentTo('u_eye', lit)).toHaveLength(1);
        expect(fake.sentTo('u_model', lit)).toHaveLength(3);
    });

    it('keeps the lighting it was given, even if the caller changes its vectors afterwards', () => {
        const fake = createFakeWebGL();
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);
        const lit = fake.programWith('u_isLightSource');
        const sun = { direction: { x: 0, y: 1, z: 0 }, color: { x: 1, y: 1, z: 1 } };
        const moon = { direction: { x: 0, y: -1, z: 0 }, color: { x: 0, y: 0, z: 0 } };

        renderer.setCelestialLighting(sun, moon);
        sun.direction.x = 1;
        sun.direction.y = 0;
        fake.calls.length = 0;
        drawFrame(renderer, () => renderer.drawMesh(cube, identity(), { x: 1, y: 0, z: 0 }));

        expect(fake.sentTo('u_sunDirection', lit).map((call) => call.args.slice(1))).toEqual([[0, 1, 0]]);
    });

    it('sends this frame\'s camera, not the last frame\'s', () => {
        const fake = createFakeWebGL();
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);
        const lit = fake.programWith('u_isLightSource');
        const lastFrame = identity();
        const thisFrame = identity();
        thisFrame.elements[12] = 5;

        drawFrame(renderer, () => renderer.drawMesh(cube, identity(), { x: 1, y: 0, z: 0 }), lastFrame);
        fake.calls.length = 0;
        drawFrame(renderer, () => renderer.drawMesh(cube, identity(), { x: 1, y: 0, z: 0 }), thisFrame);

        expect(fake.sentTo('u_viewProj', lit).map((call) => call.args[2])).toEqual([thisFrame.elements]);
    });

    it('fills a rect as a scissored clear, in whole pixels with y flipped for GL, and turns the scissor back off', () => {
        const fake = createFakeWebGL(800, 600);
        const renderer = new WebGLRenderer(fake.canvas);
        // The scene's projection: 800 x 600 logical units, y down
        const ortho = orthographic(0, 800, 600, 0, 0.1, 100);

        drawFrame(renderer, () => {}, ortho);
        fake.calls.length = 0;
        drawFrame(renderer, () => renderer.fillRect(100, 50, 200, 100, { x: 0.5, y: 0.25, z: 0 }), ortho);

        const names = fake.calls.map((call) => call.name);
        const at = (name: string): number => names.indexOf(name);
        const args = (name: string): unknown[] => fake.calls[at(name)].args;
        const { gl } = fake;

        expect(fake.calls.find((call) => call.name === 'enable' && call.args[0] === gl.SCISSOR_TEST)).toBeDefined();
        expect(args('scissor')).toEqual([100, 450, 200, 100]);
        // The fill's own clear comes after the scissor is set, and before it's turned off
        const fillClear = names.lastIndexOf('clearColor');
        expect(fake.calls[fillClear].args).toEqual([0.5, 0.25, 0, 1]);
        expect(fillClear).toBeGreaterThan(at('scissor'));
        // After the fill, not beginFrame's backstop
        const scissorOff = fake.calls.findIndex((call, i) => i > fillClear && call.name === 'disable' && call.args[0] === gl.SCISSOR_TEST);
        expect(scissorOff).toBeGreaterThan(fillClear);
        expect(scissorAt(fake, 'clearColor').at(-1)).toBe(true);
    });

    it('replays a clear and a fill in the order they were called', () => {
        const fake = createFakeWebGL(800, 600);
        const renderer = new WebGLRenderer(fake.canvas);
        const ortho = orthographic(0, 800, 600, 0, 0.1, 100);

        drawFrame(renderer, () => {}, ortho);
        fake.calls.length = 0;
        drawFrame(renderer, () => {
            renderer.clear(0.15, 0.15, 0.15, 1);
            renderer.fillRect(0, 0, 800, 600, { x: 0, y: 0, z: 0 });
        }, ortho);

        const colors = fake.calls.filter((call) => call.name === 'clearColor').map((call) => call.args);
        // beginFrame clears first, whatever color it uses, so look at the last two
        expect(colors.slice(-2)).toEqual([[0.15, 0.15, 0.15, 1], [0, 0, 0, 1]]);
    });

    it('skips the sky pass in a frame that opens with a clear, which would paint over it', () => {
        const fake = createFakeWebGL(800, 600);
        const renderer = new WebGLRenderer(fake.canvas);
        const ortho = orthographic(0, 800, 600, 0, 0.1, 100);

        // The sky is the only thing an empty frame draws, so this one means something
        drawFrame(renderer, () => {});
        expect(fake.count('drawArrays')).toBeGreaterThan(0);
        fake.calls.length = 0;

        drawFrame(renderer, () => {
            renderer.clear(0.15, 0.15, 0.15, 1);
        }, ortho);

        expect(fake.count('drawArrays')).toBe(0);
    });

    it('runs no shadow depth pass in a frame that declares no caster, after one that did', () => {
        const fake = createFakeWebGL();
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);
        const origin = { x: 0, y: 0, z: 0 };

        // A world frame with shadows on, so the check below means something
        drawFrame(renderer, () => {
            renderer.setShadowCaster({ x: 0, y: 1, z: 0 }, 1, origin);
            renderer.drawMesh(cube, identity(), { x: 1, y: 1, z: 1 });
        });
        expect(fake.count('bindFramebuffer')).toBeGreaterThan(0);
        fake.calls.length = 0;

        // Like a scene_2d frame: no setShadowCaster
        drawFrame(renderer, () => {});

        expect(fake.count('bindFramebuffer')).toBe(0);
    });
});

describe('WebGLRenderer.clipToRect on a fake GL context', () => {
    it('clips every draw after it to the rect, in whole pixels with y flipped for GL', () => {
        const fake = createFakeWebGL(800, 600);
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);

        drawFrame(renderer, () => {
            renderer.clear(0.15, 0.15, 0.15, 1);
            renderer.clipToRect(100, 50, 200, 100);
            renderer.drawMesh(cube, identity(), { x: 1, y: 1, z: 1 });
        }, SCENE_ORTHO);

        expect(scissorAt(fake, 'drawArrays')).toEqual([true]);
        expect(lastScissor(fake)).toEqual([100, 450, 200, 100]);
    });

    it('turns the clip off before the next frame: its first clear and every draw are whole-canvas', () => {
        const fake = createFakeWebGL(800, 600);
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);
        drawFrame(renderer, () => {
            renderer.clear(0.15, 0.15, 0.15, 1);
            renderer.clipToRect(100, 50, 200, 100);
            renderer.drawMesh(cube, identity(), { x: 1, y: 1, z: 1 });
        }, SCENE_ORTHO);
        // The clip was on, so the checks below mean something
        expect(scissorAt(fake, 'drawArrays')).toEqual([true]);
        const clipped = { clears: fake.count('clear'), draws: fake.count('drawArrays') };

        // A world frame: sky and a mesh, no clip
        drawFrame(renderer, () => renderer.drawMesh(cube, identity(), { x: 1, y: 1, z: 1 }));

        expect(scissorAt(fake, 'clear').slice(clipped.clears)).not.toContain(true);
        expect(scissorAt(fake, 'drawArrays').slice(clipped.draws)).not.toContain(true);
    });

    it('keeps the clip on after a fill, instead of the fill turning the scissor off', () => {
        const fake = createFakeWebGL(800, 600);
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);

        drawFrame(renderer, () => {
            renderer.clear(0.15, 0.15, 0.15, 1);
            renderer.clipToRect(100, 50, 200, 100);
            renderer.fillRect(0, 0, 800, 600, { x: 0, y: 0, z: 0 });
            renderer.drawMesh(cube, identity(), { x: 1, y: 1, z: 1 });
        }, SCENE_ORTHO);

        expect(scissorAt(fake, 'drawArrays')).toEqual([true]);
        expect(lastScissor(fake)).toEqual([100, 450, 200, 100]);
    });

    describe('a fill after a clip', () => {
        // The scissor the fill's clear ran under: the last one set before it
        const fillScissor = (fake: FakeWebGL, color: number[]): unknown[] | undefined => {
            const fillAt = fake.calls.findIndex((call) => call.name === 'clearColor'
                && call.args.slice(0, 3).every((value, i) => value === color[i]));
            if (fillAt < 0) return undefined;
            return fake.calls.slice(0, fillAt).filter((call) => call.name === 'scissor').at(-1)?.args;
        };

        const clippedFill = (x: number, y: number, width: number, height: number): FakeWebGL => {
            const fake = createFakeWebGL(800, 600);
            const renderer = new WebGLRenderer(fake.canvas);
            drawFrame(renderer, () => {
                renderer.clear(0.15, 0.15, 0.15, 1);
                renderer.clipToRect(100, 50, 200, 100);
                renderer.fillRect(x, y, width, height, { x: 0.5, y: 0.25, z: 0 });
            }, SCENE_ORTHO);
            return fake;
        };

        it('is trimmed to the clip when it\'s bigger', () => {
            expect(fillScissor(clippedFill(0, 0, 800, 600), [0.5, 0.25, 0])).toEqual([100, 450, 200, 100]);
        });

        it('keeps only the part inside the clip when it straddles the edge', () => {
            // x 250..350 against the clip's 100..300; logical y 75..125 is GL y 475..525, inside the clip's 450..550
            expect(fillScissor(clippedFill(250, 75, 100, 50), [0.5, 0.25, 0])).toEqual([250, 475, 50, 50]);
        });

        it('draws nothing when it\'s wholly outside the clip', () => {
            expect(fillScissor(clippedFill(500, 300, 50, 50), [0.5, 0.25, 0])).toBeUndefined();
        });
    });

    it('replaces the clip on a second call, rather than intersecting the two', () => {
        const fake = createFakeWebGL(800, 600);
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);

        drawFrame(renderer, () => {
            renderer.clear(0.15, 0.15, 0.15, 1);
            renderer.clipToRect(100, 50, 200, 100);
            renderer.clipToRect(0, 0, 400, 300);
            renderer.drawMesh(cube, identity(), { x: 1, y: 1, z: 1 });
        }, SCENE_ORTHO);

        expect(scissorAt(fake, 'drawArrays')).toEqual([true]);
        expect(lastScissor(fake)).toEqual([0, 300, 400, 300]);
    });

    it('never runs the shadow depth pass clipped, even in a frame that clips', () => {
        const fake = createFakeWebGL(800, 600);
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);
        const origin = { x: 0, y: 0, z: 0 };
        const clippedShadowFrame = (): void => drawFrame(renderer, () => {
            renderer.setShadowCaster({ x: 0, y: 1, z: 0 }, 1, origin);
            renderer.clipToRect(100, 50, 200, 100);
            renderer.drawMesh(cube, identity(), { x: 1, y: 1, z: 1 });
        }, SCENE_ORTHO);

        // Twice, so the second depth pass follows a frame that ended clipped
        clippedShadowFrame();
        clippedShadowFrame();

        // The replay's mesh was clipped, so the check below means something
        expect(scissorAt(fake, 'drawArrays')).toContain(true);
        expect(fake.count('bindFramebuffer')).toBeGreaterThan(0);
        expect(scissorAt(fake, 'bindFramebuffer')).not.toContain(true);
    });

    it('never turns the scissor on in a frame with no clip, outside a fill', () => {
        const fake = createFakeWebGL(800, 600);
        const renderer = new WebGLRenderer(fake.canvas);
        const cube = renderer.createCubeMesh(1);

        drawFrame(renderer, () => {
            renderer.clear(0.15, 0.15, 0.15, 1);
            renderer.fillRect(0, 0, 800, 600, { x: 0, y: 0, z: 0 });
            renderer.drawMesh(cube, identity(), { x: 1, y: 1, z: 1 });
        }, SCENE_ORTHO);

        expect(fake.calls.filter((call) => call.name === 'enable' && call.args[0] === fake.gl.SCISSOR_TEST)).toHaveLength(1);
        expect(scissorAt(fake, 'drawArrays')).toEqual([false]);
    });
});

// Image files that load, unless server.failing is set. Restored after each test by the vitest config (unstubGlobals).
const serveImages = (server = { failing: false }): string[] => {
    const requested: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
        requested.push(url);
        return { ok: !server.failing, blob: async () => new Blob() };
    });
    vi.stubGlobal('createImageBitmap', async () => ({ width: 2, height: 2 }));
    return requested;
};

describe('WebGLRenderer.loadTexture', () => {
    it('makes one GL texture when the same id is asked for twice before the first load finishes', async () => {
        const fake = createFakeWebGL();
        const renderer = new WebGLRenderer(fake.canvas);
        const requested = serveImages();
        fake.calls.length = 0;

        const [first, second] = await Promise.all([renderer.loadTexture('npc'), renderer.loadTexture('npc')]);

        expect(fake.count('createTexture')).toBe(1);
        expect(requested).toHaveLength(1);
        expect(second).toBe(first);
    });

    it('tries again after a load fails, instead of keeping the failure', async () => {
        const fake = createFakeWebGL();
        const renderer = new WebGLRenderer(fake.canvas);
        const server = { failing: true };
        serveImages(server);

        await expect(renderer.loadTexture('npc')).rejects.toThrow();
        server.failing = false;

        await expect(renderer.loadTexture('npc')).resolves.toEqual({ id: 'npc' });
    });
});
