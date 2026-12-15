import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
} from 'vitest';
import WebPromptOverlay from './webPromptOverlay';
import type { InputDevice } from '../input/webInput';
import { FakeElement, installFakeDom } from '../../../testing/fakeDom';

describe('WebPromptOverlay', () => {
    let overlay: WebPromptOverlay;
    let hint: FakeElement;
    let device: InputDevice;

    beforeEach(() => {
        installFakeDom();
        vi.stubGlobal('getComputedStyle', () => ({ position: 'relative' }));
        device = 'keyboard';
        const container = new FakeElement();
        overlay = new WebPromptOverlay(container as unknown as HTMLElement, () => device);
        [hint] = container.children;
    });

    it.each([[1, '14px'], [1.5, '21px'], [2, '28px']])('draws the hint at %sx', (textScale, fontSize) => {
        overlay.render({ x: 0.5, y: 0.5, textScale });

        expect(hint.style.fontSize).toBe(fontSize);
    });

    it('follows the last device used', () => {
        const label = (): string | undefined => (hint as unknown as { textContent?: string }).textContent;
        overlay.render({ x: 0.5, y: 0.5, textScale: 1 });
        expect(label()).toBe('E');

        device = 'gamepad';
        overlay.render({ x: 0.5, y: 0.5, textScale: 1 });

        expect(label()).toBe('Ⓐ');
    });

    it('hides on null', () => {
        overlay.render({ x: 0.5, y: 0.5, textScale: 1 });
        expect(hint.style.display).toBe('block');

        overlay.render(null);

        expect(hint.style.display).toBe('none');
    });
});
