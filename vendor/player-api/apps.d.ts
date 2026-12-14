import "./types";
export type SettingsSection = "serial_header" | "server_urls_header" | "wifi_header" | "ethernet_header" | "proxy_header" | "date_time_header" | "display_header" | "sound_header" | "site_header" | "advanced_header";
/** Both options need MAP v6.0+; older players ignore them. */
export interface SettingsAppOptions {
    /** Security password. */
    pwd?: string;
    /** Sections to show. Omitted or empty: all sections. */
    visibleHeaders?: SettingsSection[];
}
/** Opens the player's Diagnostics app. Playback (and this template) is closed. MAP v5.0+. */
export declare function openDiagnosticsApp(): void;
/** Opens the player's Settings app. Playback (and this template) is closed. MAP v5.0+. */
export declare function openSettingsApp(options?: SettingsAppOptions): void;
