import type { Clock } from '../../services/clock';

export default class WebClock implements Clock {
    // Milliseconds, as performance.now() gives them. Everything handed out is in seconds.
    private currentTime: number = 0;

    private lastTime: number = 0;

    private deltaTime: number = 0;

    constructor() {
        this.currentTime = performance.now();
        this.lastTime = this.currentTime;
    }

    public getTime(): number {
        return this.currentTime / 1000;
    }

    public getDeltaTime(): number {
        return this.deltaTime;
    }

    public update(): void {
        this.currentTime = performance.now();
        this.deltaTime = (this.currentTime - this.lastTime) / 1000;
        this.lastTime = this.currentTime;
    }
}
