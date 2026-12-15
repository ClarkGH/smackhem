import { InputState } from '../../../core/input';

// Physical keys (KeyboardEvent.code), not the characters they type: Shift or Caps Lock can change the
// character between press and release, and a release that doesn't match its press leaves the key held
export interface KeyMapping {
    forward: string[];
    backward: string[];
    left: string[];
    right: string[];
}

export const DEFAULT_KEY_MAPPING: KeyMapping = {
    forward: ['KeyW', 'ArrowUp'],
    backward: ['KeyS', 'ArrowDown'],
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
};

// Browser "standard" gamepad layout, Xbox labels (A bottom, B right, X left, Y top)
const PAD_BUTTON = {
    A: 0,
    B: 1,
    Y: 3,
    START: 9,
    UP: 12,
    DOWN: 13,
    LEFT: 14,
    RIGHT: 15,
} as const;

// Which device the player last touched, so on-screen prompts can show its button
export type InputDevice = 'keyboard' | 'gamepad';

// Mouse travel, in pixels added up since the pad was last used, before prompts switch back to the keyboard.
// Added up rather than per event, so a slow deliberate move (many 1-2 px events) still switches, but a bump doesn't.
const MOUSE_SWITCH_TRAVEL = 8;

const STICK_DEADZONE = 0.15;
// A left stick push past this counts as one menu step
const STICK_NAVIGATE_THRESHOLD = 0.5;

export interface WebInputState {
    axes : {
        mouseLookX: number;
        mouseLookY: number;
        padLookX: number;
        padLookY: number;
    };
    // Held keys by KeyboardEvent.code, matched against the KeyMapping
    pressedKeys: Set<string>;
    keyMapping: KeyMapping;
    toggleDebugHUD: boolean;
    pause: boolean;
    interact: boolean;
    back: boolean;
    // The menu button: Escape, Start, or losing the cursor during play
    menu: boolean;
    // Whether a menu is showing, so losing the cursor to it isn't read as a pause request
    menuOpen: boolean;
    // Last menu step pressed this frame
    navigate: { x: number; y: number };
    // The navigator.getGamepads() slot being read, -1 for none
    padSlot: number;
    // Previous frame's gamepad state, to act on presses rather than holds
    padButtons: boolean[];
    padStickStep: { x: number; y: number };
    lastDevice: InputDevice;
    // Mouse pixels moved since the pad was last used, see MOUSE_SWITCH_TRAVEL
    mouseTravel: number;
}

export const createWebInputState = (keyMapping?: KeyMapping): WebInputState => ({
    axes: {
        mouseLookX: 0,
        mouseLookY: 0,
        padLookX: 0,
        padLookY: 0,
    },
    pressedKeys: new Set<string>(),
    keyMapping: keyMapping || DEFAULT_KEY_MAPPING,
    toggleDebugHUD: false,
    pause: false,
    interact: false,
    back: false,
    menu: false,
    menuOpen: false,
    navigate: { x: 0, y: 0 },
    padSlot: -1,
    padButtons: [],
    padStickStep: { x: 0, y: 0 },
    lastDevice: 'keyboard',
    mouseTravel: 0,
});

export const setupWebInput = (
    canvas: HTMLCanvasElement,
    core: InputState,
    webState: WebInputState,
) => {
    canvas.addEventListener('mousemove', (e) => {
        // Several events can arrive per frame, keep all of them
        webState.axes.mouseLookX += e.movementX;
        webState.axes.mouseLookY += e.movementY;
        webState.mouseTravel += Math.abs(e.movementX) + Math.abs(e.movementY);
        if (webState.mouseTravel > MOUSE_SWITCH_TRAVEL) webState.lastDevice = 'keyboard';
    });

    const handleKeyDown = (e: KeyboardEvent) => {
        webState.pressedKeys.add(e.code);
        webState.lastDevice = 'keyboard';
        // A held key keeps sending keydown: actions take only the first, like the pad's buttons. Menu steps take them all.
        const isPress = !e.repeat;
        // Toggle debug HUD on F3 (debug keys live on the F-keys, see docs/controls.md)
        if (e.key === 'F3') {
            if (isPress) webState.toggleDebugHUD = true;
            // Prevent the browser's find-next
            e.preventDefault();
        }
        // Pause on space key
        if (e.key === ' ' || e.key === 'Space') {
            if (isPress) webState.pause = true;
            e.preventDefault(); // Prevent page scroll
        }
        // Interact on the E key (by code, it's the only letter here, see KeyMapping), Enter also confirms in menus
        if (isPress && (e.code === 'KeyE' || e.key === 'Enter')) {
            webState.interact = true;
        }
        if (e.key === 'Escape' || e.key === 'Backspace') {
            if (isPress) webState.back = true;
            e.preventDefault();
        }
        // Escape is also the menu button: it opens the pause menu during play
        if (isPress && e.key === 'Escape') {
            webState.menu = true;
        }
        // Embedded in a page (itch.io), these would scroll it around the game
        if (e.key.startsWith('Arrow') || e.key === 'Enter') {
            e.preventDefault();
        }
        // Menu steps from the movement keys, key repeat scrolls through items
        const mapping = webState.keyMapping;
        if (mapping.forward.includes(e.code)) webState.navigate.y = 1;
        if (mapping.backward.includes(e.code)) webState.navigate.y = -1;
        if (mapping.left.includes(e.code)) webState.navigate.x = -1;
        if (mapping.right.includes(e.code)) webState.navigate.x = 1;
    };

    // By code, so it always matches its keydown whatever Shift or Caps Lock did in between
    const handleKeyUp = (e: KeyboardEvent) => {
        webState.pressedKeys.delete(e.code);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    // Keys let go while the page doesn't have focus (an alert, another tab) never send keyup,
    // so forget them all rather than walk on forever
    window.addEventListener('blur', () => webState.pressedKeys.clear());

    canvas.addEventListener('click', () => {
        canvas.requestPointerLock();
    });
    // Browsers release the cursor on Escape and may not pass that Escape on to the page,
    // so losing the cursor during play counts as the menu button. A menu releasing it doesn't.
    document.addEventListener('pointerlockchange', () => {
        if (!document.pointerLockElement && !webState.menuOpen) {
            webState.menu = true;
        }
    });
    // e.g. an iframe without pointer lock permission
    document.addEventListener('pointerlockerror', () => {
        console.warn('Pointer lock refused, mouse look needs the cursor captured');
    });

    window.addEventListener('gamepadconnected', (e) => {
        console.log(`Gamepad connected: ${e.gamepad.id}`);
    });

    window.addEventListener('gamepaddisconnected', (e) => {
        console.log(`Gamepad disconnected: ${e.gamepad.id}`);
    });
};

const stickStep = (value: number): number => {
    if (value > STICK_NAVIGATE_THRESHOLD) return 1;
    if (value < -STICK_NAVIGATE_THRESHOLD) return -1;
    return 0;
};

// The slot to read, -1 for none. The first standard-layout pad, since PAD_BUTTON assumes that layout and
// other devices can show up as gamepads. Failing that, the first one there.
const findPadSlot = (pads: readonly (Gamepad | null)[]): number => {
    let fallback = -1;
    for (let i = 0; i < pads.length; i += 1) {
        const pad = pads[i];
        if (pad?.mapping === 'standard') return i;
        if (pad && fallback < 0) fallback = i;
    }
    return fallback;
};

const NO_PADS: readonly (Gamepad | null)[] = [];

// A browser can lack the Gamepad API, or refuse it inside an iframe. The keyboard and mouse still work then
const readPads = (): readonly (Gamepad | null)[] => {
    try {
        return navigator.getGamepads();
    } catch {
        return NO_PADS;
    }
};

export const syncWebInput = (
    coreState: InputState,
    webState: WebInputState,
): { toggleDebugHUD: boolean; pause: boolean; interact: boolean } => {
    // Reset toggle flags after sync (they're consumed once per frame)
    const toggleDebugHUD = webState.toggleDebugHUD;
    webState.toggleDebugHUD = false;
    let pause = webState.pause;
    webState.pause = false;
    let interact = webState.interact;
    webState.interact = false;
    let back = webState.back;
    webState.back = false;
    let menu = webState.menu;
    webState.menu = false;
    let navigateX = webState.navigate.x;
    let navigateY = webState.navigate.y;
    webState.navigate.x = 0;
    webState.navigate.y = 0;

    let finalLookRateX = 0;
    let finalLookRateY = 0;
    let finalMoveX = 0;
    let finalMoveY = 0;

    const mapping = webState.keyMapping;
    const isKeyPressed = (keys: string[]): boolean => keys.some(
        (key) => webState.pressedKeys.has(key),
    );

    if (isKeyPressed(mapping.forward)) finalMoveY += 1;
    if (isKeyPressed(mapping.backward)) finalMoveY -= 1;
    if (isKeyPressed(mapping.left)) finalMoveX -= 1;
    if (isKeyPressed(mapping.right)) finalMoveX += 1;

    // Normalize diagonal movement
    if (finalMoveX !== 0 && finalMoveY !== 0) {
        const len = Math.sqrt(finalMoveX * finalMoveX + finalMoveY * finalMoveY);
        finalMoveX /= len;
        finalMoveY /= len;
    }

    const pads = readPads();
    const padSlot = findPadSlot(pads);
    if (padSlot !== webState.padSlot) {
        // What was held on the last pad says nothing about this one, and would swallow its first press
        webState.padSlot = padSlot;
        webState.padButtons.length = 0;
        webState.padStickStep.x = 0;
        webState.padStickStep.y = 0;
    }
    const gamepad = pads[padSlot];
    if (gamepad) {
        // A device without the standard layout can have fewer than 4 axes, and undefined here would turn
        // the player's position into NaN for good
        const readAxis = (index: number): number => gamepad.axes[index] ?? 0;
        const dz = (v: number) => (Math.abs(v) < STICK_DEADZONE ? 0 : v);
        const padMoveX = dz(readAxis(0));
        const padMoveY = dz(readAxis(1));

        // The right stick is a turn rate, kept apart from the mouse's distance
        finalLookRateX = dz(readAxis(2));
        finalLookRateY = dz(readAxis(3));

        if (padMoveX !== 0 || padMoveY !== 0) {
            // Cap at length 1, not normalize: a corner can read (1, 1), a half tilt stays half speed
            const padLength = Math.sqrt(padMoveX * padMoveX + padMoveY * padMoveY);
            const padScale = padLength > 1 ? 1 / padLength : 1;
            finalMoveX = padMoveX * padScale;
            finalMoveY = -padMoveY * padScale;
        }

        // Buttons act on the press, not while held
        const justPressed = (index: number): boolean => {
            const isPressed = gamepad.buttons[index]?.pressed ?? false;
            const wasPressed = webState.padButtons[index] ?? false;
            webState.padButtons[index] = isPressed;
            return isPressed && !wasPressed;
        };
        const padA = justPressed(PAD_BUTTON.A);
        const padB = justPressed(PAD_BUTTON.B);
        const padY = justPressed(PAD_BUTTON.Y);
        const padStart = justPressed(PAD_BUTTON.START);
        const padUp = justPressed(PAD_BUTTON.UP);
        const padDown = justPressed(PAD_BUTTON.DOWN);
        const padLeft = justPressed(PAD_BUTTON.LEFT);
        const padRight = justPressed(PAD_BUTTON.RIGHT);

        // Any press or stick push makes the pad the device prompts show
        const padTouched = padA || padB || padY || padStart || padUp || padDown || padLeft || padRight
            || padMoveX !== 0 || padMoveY !== 0 || finalLookRateX !== 0 || finalLookRateY !== 0;
        if (padTouched) {
            webState.lastDevice = 'gamepad';
            webState.mouseTravel = 0;
        }

        if (padA) interact = true;
        if (padB) back = true;
        if (padY) pause = true;
        if (padStart) menu = true;
        if (padUp) navigateY = 1;
        if (padDown) navigateY = -1;
        if (padLeft) navigateX = -1;
        if (padRight) navigateX = 1;

        // One menu step per left stick push, stick up is negative
        const stepX = stickStep(readAxis(0));
        const stepY = -stickStep(readAxis(1));
        if (stepX !== 0 && stepX !== webState.padStickStep.x) navigateX = stepX;
        if (stepY !== 0 && stepY !== webState.padStickStep.y) navigateY = stepY;
        webState.padStickStep.x = stepX;
        webState.padStickStep.y = stepY;
    }

    // update core
    coreState.axes.lookX = webState.axes.mouseLookX;
    coreState.axes.lookY = webState.axes.mouseLookY;
    coreState.axes.lookRateX = finalLookRateX;
    coreState.axes.lookRateY = finalLookRateY;
    coreState.axes.moveX = finalMoveX;
    coreState.axes.moveY = finalMoveY;

    if (interact) coreState.actions.Interact = true;
    if (pause) coreState.actions.Pause = true;
    if (toggleDebugHUD) coreState.actions.ToggleDebugHUD = true;
    if (back) coreState.actions.Back = true;
    if (menu) coreState.actions.Menu = true;
    if (navigateX !== 0) coreState.navigate.x = navigateX;
    if (navigateY !== 0) coreState.navigate.y = navigateY;

    // Reset mouse deltas or they repeat frames
    webState.axes.mouseLookX = 0;
    webState.axes.mouseLookY = 0;

    return { toggleDebugHUD, pause, interact };
};
