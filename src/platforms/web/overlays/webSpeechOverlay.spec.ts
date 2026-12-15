import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
} from 'vitest';
import WebSpeechOverlay from './webSpeechOverlay';
import type { SpeechView } from '../../../services/speechOverlay';
import { FakeElement, installFakeDom } from '../../../testing/fakeDom';

const YES_NO = ['Yes', 'No'];

const view = (choice: SpeechView['choice']): SpeechView => ({
    text: 'Begin combat', x: 0.5, y: 0.4, choice, textScale: 1,
});

describe('WebSpeechOverlay', () => {
    let overlay: WebSpeechOverlay;
    let bubble: FakeElement;
    // The option list, and its rows
    let optionList: FakeElement;
    // Each visible row as [mark, label]: the mark sits in its own fixed-width slot
    const rowText = (): string[][] => optionList.children
        .filter((row) => row.style.display !== 'none')
        .map((row) => row.children.map((span) => (span as unknown as { textContent?: string }).textContent ?? ''));

    beforeEach(() => {
        installFakeDom();
        vi.stubGlobal('getComputedStyle', () => ({ position: 'relative' }));
        const container = new FakeElement();
        overlay = new WebSpeechOverlay(container as unknown as HTMLElement);
        [bubble] = container.children;
        [, optionList] = bubble.children;
    });

    it('shows a plain line with no options', () => {
        overlay.render(view(null));

        expect(bubble.style.display).toBe('block');
        expect(optionList.style.display).toBe('none');
    });

    it('lists the options, marking the selected one with a shape, not just bold', () => {
        overlay.render(view({ options: YES_NO, selected: 0 }));

        expect(optionList.style.display).toBe('block');
        expect(rowText()).toEqual([['▶', 'Yes'], ['', 'No']]);
        expect(optionList.children[0].style.fontWeight).toBe('bold');
    });

    it('moves the mark when the selection moves, reusing its rows', () => {
        overlay.render(view({ options: YES_NO, selected: 0 }));
        const rows = [...optionList.children];

        overlay.render(view({ options: YES_NO, selected: 1 }));

        expect(rowText()).toEqual([['', 'Yes'], ['▶', 'No']]);
        expect(optionList.children).toEqual(rows);
    });

    it('hides the options again for a plain line after a choice', () => {
        overlay.render(view({ options: YES_NO, selected: 0 }));

        overlay.render(view(null));

        expect(optionList.style.display).toBe('none');
    });

    // The container is 800 x 600. The bubble hangs up from its anchor, centered across it.
    it.each([
        ['the middle', 0.5, 0.5, 400, 300],
        ['the left edge', 0, 0.5, 100, 300],
        ['the right edge', 1, 0.5, 700, 300],
        ['the top edge', 0.5, 0, 400, 80],
        ['the bottom edge', 0.5, 1, 400, 600],
    ])('keeps the whole bubble on screen when anchored at %s', (_where, x, y, left, top) => {
        bubble.rect.width = 200;
        bubble.rect.height = 80;

        overlay.render({ ...view(null), x, y });

        expect(bubble.style.left).toBe(`${left}px`);
        expect(bubble.style.top).toBe(`${top}px`);
    });

    it.each([[1, '16px'], [1.5, '24px'], [2, '32px']])('draws text at %sx', (textScale, fontSize) => {
        overlay.render({ ...view(null), textScale });

        expect(bubble.style.fontSize).toBe(fontSize);
    });

    it('lets the bubble grow with its text, but never wider than the screen', () => {
        // In em, so it follows the font size
        expect(bubble.style.maxWidth).toBe('min(18em, 100%)');
        expect(bubble.style.boxSizing).toBe('border-box');
    });

    it('sizes the text before placing the bubble, since bigger text makes a bigger bubble', () => {
        Object.defineProperty(bubble, 'offsetHeight', { get: () => (bubble.style.fontSize === '32px' ? 160 : 80) });

        overlay.render({ ...view(null), y: 0, textScale: 2 });

        expect(bubble.style.top).toBe('160px');
    });

    it('hides the bubble on null', () => {
        overlay.render(view({ options: YES_NO, selected: 0 }));

        overlay.render(null);

        expect(bubble.style.display).toBe('none');
    });
});
