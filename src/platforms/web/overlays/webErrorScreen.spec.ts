import {
    describe,
    it,
    expect,
    beforeEach,
} from 'vitest';
import showErrorScreen from './webErrorScreen';
import {
    FakeCanvas,
    FakeElement,
    installFakeDom,
    type FakeDocument,
} from '../../../testing/fakeDom';

describe('showErrorScreen', () => {
    let document: FakeDocument;
    let container: FakeElement;

    const show = (error: unknown): void => showErrorScreen(container as unknown as HTMLElement, error);

    const lines = (): string[] => container.children[0].children
        .map((line) => (line as unknown as { textContent?: string }).textContent ?? '');

    beforeEach(() => {
        ({ document } = installFakeDom());
        container = new FakeElement();
    });

    it('says the game stopped, what to do, and what went wrong', () => {
        show(new Error('Failed to compile shaders'));

        expect(lines()).toEqual([
            'Something went wrong and the game had to stop.',
            'Reload the page to try again.',
            'Failed to compile shaders',
        ]);
    });

    it('shows a thrown value that is not an Error', () => {
        show('out of memory');

        expect(lines()[2]).toBe('out of memory');
    });

    it('leaves the detail out when the error has no message', () => {
        show(new Error(''));

        expect(lines()).toHaveLength(2);
    });

    it('covers everything, the open menu (900) included', () => {
        show(new Error('broken'));

        const { style } = container.children[0];
        expect(style.position).toBe('absolute');
        expect(style.inset).toBe('0');
        expect(Number(style.zIndex)).toBeGreaterThan(900);
    });

    it('gives the mouse back when the game had captured it', () => {
        new FakeCanvas().requestPointerLock();

        show(new Error('broken'));

        expect(document.pointerLockElement).toBeNull();
    });
});
