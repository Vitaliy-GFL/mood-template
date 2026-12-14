import "./types";
export function openDevTools() {
    try {
        window.Player.openDevTools();
    }
    catch (error) {
        console.log("openDevTools: " + error);
    }
}
