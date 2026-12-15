import { UI_FONT_FAMILY } from '../uiText';

const addLine = (screen: HTMLElement, text: string, style: Partial<CSSStyleDeclaration> = {}): void => {
    const line = document.createElement('div');
    line.textContent = text;
    Object.assign(line.style, style);
    screen.appendChild(line);
};

/**
 * Covers the game with a message once it has stopped for good. Plain DOM and no platform services,
 * since any of those may be what broke.
 */
export const showErrorScreen = (container: HTMLElement, error: unknown): void => {
    const screen = document.createElement('div');
    Object.assign(screen.style, {
        position: 'absolute',
        inset: '0',
        zIndex: '1000', // Above the menu overlay (900)
        boxSizing: 'border-box',
        padding: '32px',
        overflow: 'auto',
        background: '#000',
        color: '#fff',
        font: `18px/1.5 ${UI_FONT_FAMILY}`,
    });
    addLine(screen, 'Something went wrong and the game had to stop.', { fontWeight: 'bold' });
    addLine(screen, 'Reload the page to try again.');

    const detail = error instanceof Error ? error.message : String(error);
    if (detail) addLine(screen, detail, { marginTop: '24px', fontSize: '16px', overflowWrap: 'anywhere' });

    container.appendChild(screen);
    // A crash during play leaves the cursor captured and hidden
    document.exitPointerLock();
};

export default showErrorScreen;
