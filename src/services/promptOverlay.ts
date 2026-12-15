export interface PromptView {
    x: number;
    y: number;
    textScale: number; // the menu text size setting, like MenuView
}

export interface PromptOverlay {
    render(view: PromptView | null): void;
}
