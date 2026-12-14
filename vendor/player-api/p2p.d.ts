import "./types";
export type Envelope = {
    type: string;
    clientId: string;
    data?: unknown;
};
export type MessageHandler = (data: unknown, fromClientId: string) => void;
export type Peer = {
    clientId: string;
    online: boolean;
    lastSeen: number;
};
export declare class P2PClient {
    private readonly channelName;
    private readonly clientId;
    private readonly isServer;
    private readonly handlers;
    private readonly peers;
    constructor(channelName: string, clientId: string, isServer?: boolean);
    on(type: string, handler: MessageHandler): void;
    emit(type: string, data?: unknown): void;
    getPeers(): Peer[];
    private tick;
    private evaluate;
    private dispatch;
}
