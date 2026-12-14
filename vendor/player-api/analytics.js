import "./types";
const getLoader = () => window.Loader;
export class AnalyticsClient {
    constructor() {
        this.sessionId = "";
        this.newSessionPromise = null;
        this.newSessionPromise = this.startNewSession();
    }
    async startNewSession() {
        this.sessionId = await getLoader().getNewAnalyticsSessionIdPromise();
    }
    async createEvent(userTriggered, customParameters) {
        await this.newSessionPromise;
        getLoader().createAnalyticsEvent(userTriggered, this.sessionId, customParameters);
    }
    getSessionId() {
        return this.sessionId;
    }
}
