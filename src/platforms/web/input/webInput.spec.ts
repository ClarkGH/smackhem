import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    vi,
} from 'vitest';
import { createInputState, type InputState } from '../../../core/input';
import { createWebInputState, syncWebInput, type WebInputState } from './webInput';

// Browser "standard" layout: axes [leftX, leftY, rightX, rightY], 17 buttons
interface FakePad {
    axes: number[];
    buttons: { pressed: boolean }[];
    mapping?: string;
}

const createPad = (): FakePad => ({
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
});

describe('web gamepad mapping', () => {
    let pad: FakePad;
    let core: InputState;
    let web: WebInputState;

    // One frame: sync, then clear the edge flags the way getIntent does
    const frame = (): InputState => {
        syncWebInput(core, web);
        const snapshot = JSON.parse(JSON.stringify(core)) as InputState;
        core.actions.Interact = false;
        core.actions.Back = false;
        core.actions.Pause = false;
        core.actions.Menu = false;
        core.navigate.x = 0;
        core.navigate.y = 0;
        return snapshot;
    };

    beforeEach(() => {
        pad = createPad();
        core = createInputState();
        web = createWebInputState();
        vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('maps A to interact, B to back and Y to the instance toggle', () => {
        pad.buttons[0].pressed = true;
        pad.buttons[1].pressed = true;
        pad.buttons[3].pressed = true;

        const state = frame();

        expect(state.actions.Interact).toBe(true);
        expect(state.actions.Back).toBe(true);
        expect(state.actions.Pause).toBe(true);
    });

    it('maps Start to the menu button', () => {
        pad.buttons[9].pressed = true;

        expect(frame().actions.Menu).toBe(true);
        expect(frame().actions.Menu).toBe(false);
    });

    it('acts on the press, not while the button is held', () => {
        pad.buttons[0].pressed = true;
        expect(frame().actions.Interact).toBe(true);
        expect(frame().actions.Interact).toBe(false);

        pad.buttons[0].pressed = false;
        frame();
        pad.buttons[0].pressed = true;
        expect(frame().actions.Interact).toBe(true);
    });

    it('steps menus with the D-pad, up is +1', () => {
        pad.buttons[12].pressed = true;
        expect(frame().navigate.y).toBe(1);

        pad.buttons[12].pressed = false;
        pad.buttons[15].pressed = true;
        expect(frame().navigate.x).toBe(1);
    });

    it('steps menus once per left stick push', () => {
        // Stick up is negative on the axis
        pad.axes[1] = -0.9;
        expect(frame().navigate.y).toBe(1);
        expect(frame().navigate.y).toBe(0);

        pad.axes[1] = 0;
        frame();
        pad.axes[1] = 0.9;
        expect(frame().navigate.y).toBe(-1);
    });

    it('sends the right stick as a turn rate, not as mouse movement', () => {
        pad.axes[2] = 0.8;
        web.axes.mouseLookX = 12;

        const state = frame();

        expect(state.axes.lookRateX).toBeCloseTo(0.8);
        expect(state.axes.lookX).toBe(12);
    });

    it('ignores stick drift inside the deadzone', () => {
        pad.axes[2] = 0.1;
        pad.axes[0] = 0.1;

        const state = frame();

        expect(state.axes.lookRateX).toBe(0);
        expect(state.axes.moveX).toBe(0);
    });

    it('caps a full diagonal on the left stick at full speed', () => {
        // Some pads report (1, 1) at the corner, a length of about 1.41
        pad.axes[0] = 1;
        pad.axes[1] = -1;

        const { moveX, moveY } = frame().axes;

        expect(Math.hypot(moveX, moveY)).toBeCloseTo(1);
        expect(moveX).toBeCloseTo(moveY);
        expect(moveY).toBeGreaterThan(0);
    });

    it('keeps a partial tilt on the left stick as it is', () => {
        pad.axes[0] = 0.5;
        pad.axes[1] = 0.5;

        const { moveX, moveY } = frame().axes;

        expect(moveX).toBeCloseTo(0.5);
        expect(moveY).toBeCloseTo(-0.5);
    });

    it.each([0, 1, 2, 3])('reads the axes a pad with only %i does not have as centered', (count) => {
        pad.axes = pad.axes.slice(0, count);

        const { axes } = frame();

        // + 0 turns -0 into 0, which toEqual tells apart
        expect([axes.moveX + 0, axes.moveY + 0, axes.lookRateX + 0, axes.lookRateY + 0]).toEqual([0, 0, 0, 0]);
        expect(web.lastDevice).toBe('keyboard');
    });

    it.each([
        ['has no Gamepad API', {}],
        ['refuses it', { getGamepads: () => { throw new Error('SecurityError'); } }],
    ])('keeps the keyboard working when the browser %s', (_case, navigator) => {
        vi.stubGlobal('navigator', navigator);
        web.pressedKeys.add(web.keyMapping.forward[0]);

        expect(frame().axes.moveY).toBe(1);
    });

    describe('which controller is read', () => {
        const plugIn = (slots: (FakePad | null)[]): void => {
            vi.stubGlobal('navigator', { getGamepads: () => slots });
        };

        it('finds one in a later slot when the first is empty', () => {
            plugIn([null, null, pad]);
            pad.buttons[0].pressed = true;

            expect(frame().actions.Interact).toBe(true);
        });

        it('skips a device without the standard layout when a real controller follows it', () => {
            plugIn([{ ...createPad(), mapping: '' }, { ...pad, mapping: 'standard' }]);
            pad.buttons[0].pressed = true;

            expect(frame().actions.Interact).toBe(true);
        });

        it('still reads a controller without the standard layout when it is the only one', () => {
            plugIn([null, { ...pad, mapping: '' }]);
            pad.buttons[0].pressed = true;

            expect(frame().actions.Interact).toBe(true);
        });

        it('takes the first of two', () => {
            const second = createPad();
            plugIn([pad, second]);
            second.buttons[0].pressed = true;

            expect(frame().actions.Interact).toBe(false);
        });

        it('keeps the first press after reconnecting, though that button was down when it was unplugged', () => {
            pad.buttons[0].pressed = true;
            frame();
            plugIn([null]);
            expect(frame().actions.Interact).toBe(false);

            plugIn([pad]);

            expect(frame().actions.Interact).toBe(true);
        });

        it('keeps the first stick push after reconnecting too', () => {
            pad.axes[1] = -0.9;
            frame();
            plugIn([null]);
            frame();

            plugIn([pad]);

            expect(frame().navigate.y).toBe(1);
        });

        it('keeps the first press when another controller takes over', () => {
            pad.buttons[0].pressed = true;
            frame();
            const second = createPad();
            second.buttons[0].pressed = true;

            plugIn([null, second]);

            expect(frame().actions.Interact).toBe(true);
        });
    });
});
