import type { PlaylistItem, PlaylistItemSchedule } from "./types";
export declare function getPlaylistItems(playlistId: number): Promise<PlaylistItem[]>;
export declare function setPlaylistItemsSchedules(schedules: PlaylistItemSchedule[]): void;
export declare function areMediaFilesAvailable(mediaIds: number[]): Promise<boolean[]>;
