const getLoader = () => window.Loader;
export function getPlaylistItems(playlistId) {
    return new Promise((resolve) => {
        // Callback must be a named function on global scope for Android player.
        // Random suffix gives each call its own global, so parallel calls don't overwrite each other;
        // fn.name is set to the same value because the player looks the callback up by it.
        const name = `${playlistCallback.name}_${Math.random().toString(36).slice(2)}`;
        function playlistCallback(items) {
            delete window[name];
            resolve(items);
        }
        Object.defineProperty(playlistCallback, "name", { value: name });
        Object.defineProperty(window, name, {
            value: playlistCallback,
            configurable: true,
        });
        getLoader().getPlaylistContainerItems(playlistId, playlistCallback);
    });
}
export function setPlaylistItemsSchedules(schedules) {
    getLoader().setPlaylistItemsSchedules(schedules);
}
export function areMediaFilesAvailable(mediaIds) {
    return getLoader().areMediaFilesAvailable(mediaIds);
}
