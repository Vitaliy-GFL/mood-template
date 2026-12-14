import "./types";
export declare class AnalyticsClient {
    private sessionId;
    private newSessionPromise;
    constructor();
    startNewSession(): Promise<void>;
    createEvent(userTriggered: boolean, customParameters: Record<string, string>): Promise<void>;
    getSessionId(): string;
}
