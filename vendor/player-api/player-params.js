import "./types";
const getLoader = () => window.Loader;
export function getPlayerParameters(keys) {
    return getLoader().getPlayerParameters(keys);
}
