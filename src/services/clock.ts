export interface Clock {
    // Seconds since a start each platform picks, so only compare it with another getTime
    getTime(): number;
    // Seconds between the last two updates
    getDeltaTime(): number;
    update(): void;
}
