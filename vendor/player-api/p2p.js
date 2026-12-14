import "./types";
export class P2PClient {
    constructor(channelName, clientId, isServer = false) {
        this.handlers = new Map();
        this.peers = new Map();
        this.channelName = channelName;
        this.clientId = clientId;
        this.isServer = isServer;
        // Callback must be a named function on global scope for Android player.
        // Random suffix gives each instance its own global, so several clients don't overwrite each other;
        // fn.name is set to the same value because the player looks the callback up by it.
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        const self = this;
        const name = `${p2pCallback.name}_${Math.random().toString(36).slice(2)}`;
        function p2pCallback(senderId, _channel, payload) {
            self.dispatch(senderId, payload);
        }
        Object.defineProperty(p2pCallback, "name", { value: name });
        Object.defineProperty(window, name, { value: p2pCallback, configurable: true });
        window.Loader.joinChannel(this.clientId, this.channelName, p2pCallback);
        this.emit("ping");
        if (this.isServer) {
            const initialPingTime = Date.now();
            setTimeout(() => this.evaluate(initialPingTime), 3000);
            setInterval(() => this.tick(), 60000);
        }
    }
    on(type, handler) {
        const list = this.handlers.get(type);
        if (list) {
            list.push(handler);
        }
        else {
            this.handlers.set(type, [handler]);
        }
    }
    emit(type, data) {
        const envelope = { type, clientId: this.clientId, data };
        window.Loader.sendChannelMessage(this.clientId, this.channelName, JSON.stringify(envelope));
    }
    getPeers() {
        return Array.from(this.peers.values()).map((p) => ({ ...p }));
    }
    tick() {
        const pingTime = Date.now();
        this.emit("ping");
        setTimeout(() => this.evaluate(pingTime), 3000);
    }
    evaluate(pingTime) {
        for (const peer of this.peers.values()) {
            peer.online = peer.lastSeen >= pingTime;
        }
    }
    dispatch(_senderId, payload) {
        let envelope;
        try {
            const parsed = JSON.parse(payload);
            if (!parsed ||
                typeof parsed !== "object" ||
                typeof parsed.type !== "string" ||
                typeof parsed.clientId !== "string") {
                console.warn("P2PClient: malformed message", payload);
                return;
            }
            envelope = parsed;
        }
        catch {
            console.warn("P2PClient: malformed message", payload);
            return;
        }
        if (this.isServer) {
            const existing = this.peers.get(envelope.clientId);
            if (existing) {
                existing.online = true;
                existing.lastSeen = Date.now();
            }
            else {
                this.peers.set(envelope.clientId, {
                    clientId: envelope.clientId,
                    online: true,
                    lastSeen: Date.now(),
                });
            }
        }
        if (envelope.type === "ping") {
            this.emit("pong");
        }
        const list = this.handlers.get(envelope.type);
        if (!list)
            return;
        for (const handler of list) {
            try {
                handler(envelope.data, envelope.clientId);
            }
            catch (err) {
                console.error("P2PClient: handler threw", err);
            }
        }
    }
}
