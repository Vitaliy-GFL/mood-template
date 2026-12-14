const getLoader = () => window.Loader;
// The player draws custom zones outside the page, so they outlive it. Remember
// the non-persistent zones this page created and remove the ones still active
// on unload; persistent zones are meant to outlive the page and are left alone.
const activeCustomZones = new Set();
function deleteActiveCustomZones() {
    // deleteCustomZone() removes the name from the set; deleting the current
    // entry while iterating a Set is safe.
    for (const zoneName of activeCustomZones) {
        stopPlaybackInCustomZone(zoneName);
        deleteCustomZone(zoneName);
    }
}
export function openMediaInZone(mediaId, zoneId, loop = false, startMode) {
    getLoader().openMediaInZone(mediaId, zoneId, loop, startMode);
}
export function openMediaInCustomZone(mediaId, zoneName, loop = false, startMode) {
    getLoader().openMediaInCustomZone(mediaId, zoneName, loop, startMode);
}
export function stopPlaybackInZone(zoneId) {
    getLoader().stopPlaybackInZone(zoneId);
}
export function stopPlaybackInCustomZone(zoneName) {
    getLoader().stopPlaybackInCustomZone(zoneName);
}
export function resumeLoopPlaybackInZone(zoneId) {
    getLoader().resumeLoopPlaybackInZone(zoneId);
}
export function resumeLoopPlaybackInCustomZone(zoneName) {
    getLoader().resumeLoopPlaybackInCustomZone(zoneName);
}
export function clearPendingEventsInZone(zoneId) {
    getLoader().clearPendingEventsInZone(zoneId);
}
export function clearPendingEventsInCustomZone(zoneName) {
    getLoader().clearPendingEventsInCustomZone(zoneName);
}
export function createCustomZone(zoneName, left, top, width, height, persistent = false, behind, loopingPlaylistItemId) {
    getLoader().createCustomZone(zoneName, left, top, width, height, persistent, behind, loopingPlaylistItemId);
    if (persistent) {
        // The name may be tracked from an earlier non-persistent zone.
        activeCustomZones.delete(zoneName);
    }
    else {
        activeCustomZones.add(zoneName);
        // Same function reference, so repeated calls add the listener only once.
        window.addEventListener("beforeunload", deleteActiveCustomZones);
    }
}
export function deleteCustomZone(zoneName) {
    getLoader().deleteCustomZone(zoneName);
    activeCustomZones.delete(zoneName);
}
export function sendPlaybackActionCommand(streamId, type) {
    const playerController = getLoader().getCommunicator();
    return playerController.sendMessage("PLAYBACK_ACTION_COMMAND", { streamId, type });
}
