import "./types";
const getLoader = () => window.Loader;
/** Opens the player's Diagnostics app. Playback (and this template) is closed. MAP v5.0+. */
export function openDiagnosticsApp() {
    getLoader().openDiagnosticsApp();
}
/** Opens the player's Settings app. Playback (and this template) is closed. MAP v5.0+. */
export function openSettingsApp(options = {}) {
    const params = {};
    if (options.pwd !== undefined) {
        params.pwd = options.pwd;
    }
    if (options.visibleHeaders && options.visibleHeaders.length > 0) {
        params.visibleHeaders = options.visibleHeaders.join(",");
    }
    getLoader().openSettingsApp(params);
}
