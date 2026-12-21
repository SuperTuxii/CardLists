import {createContext} from "react";
import {io} from "socket.io-client";
import {
    websocketFinishToast,
    websocketPromiseToast,
    websocketToastIfError,
    websocketUpdateCallback
} from "./ToastUtils.js";
import {mediaTypes} from "../../common/constants.js";

const socket = io("http://localhost:8080");
export const WebsocketContext = createContext(socket);
export const TableDataContext = createContext(null);

export async function getDbAPI(params){
    return await websocketToastIfError(socket.emitWithAck("get", params));
}

export function updateInfo(item) {
    websocketPromiseToast(
        new Promise((resolve) => {
            socket.emit("update", { type: item.type, filter: { _id: item._id }});
            socket.once("updateFinished", resolve);
        }),
        `Updating ${item.name}`,
        "info",
        (toastId) => socket.on("updateProgress", websocketUpdateCallback(toastId)),
        (toastId) => socket.off("updateProgress", websocketUpdateCallback(toastId, true))
    )
}

export function updateAll(type) {
    websocketPromiseToast(
        new Promise((resolve) => {
            socket.emit("update", { type: type });
            socket.once("updateFinished", resolve);
        }),
        "Updating All",
        "info",
        (toastId) => socket.on("updateProgress", websocketUpdateCallback(toastId)),
        (toastId) => socket.off("updateProgress", websocketUpdateCallback(toastId, true))
    )
}

export function updateAllTypes() {
    for (const type of mediaTypes) {
        updateAll(type);
    }
}

export function updateListed(type, ids) {
    websocketPromiseToast(
        new Promise((resolve) => {
            socket.emit("update",  { type: type, filter: { _id: { $in: ids } }});
            socket.once("updateFinished", resolve);
        }),
        "Updating Listed",
        "info",
        (toastId) => socket.on("updateProgress", websocketUpdateCallback(toastId)),
        (toastId) => socket.off("updateProgress", websocketUpdateCallback(toastId, true))
    )
}

export async function setPinned(type, id, isPinned) {
    await socket.emitWithAck("edit", { data: { pinned: isPinned }, type: type, id: id });
}

export async function editAPI(type, id, data) {
    await websocketFinishToast(socket.emitWithAck("edit", { data: data, type: type, id: id }), "success");
}

export async function searchAPI(term, type, page = 0) {
    const response = await websocketToastIfError(socket.emitWithAck("search", { term: term, type: type, page: page }));
    return response.r ? Object.fromEntries(response.r.map((data) => {
        if (data.v.startsWith("<span>")) {
            return [data.v.replaceAll(/<\/?strong>/g, "").replace(/^<span>(.*)<\/span>.*$/, "$1"), data];
        } else if (data.t.startsWith("<span class=\"dd-more\">") || data.t.startsWith("<span class=\"dd-none\">")) {
            return [data.t.replace(/^<span class=".*">(.*)<\/span>$/, "$1"), data]
        } else if (data.t.startsWith("<span class=\"dd-all\">")) {
            data.t = "<span class=\"dd-more\">";
            return ["Show more results (" + page +"/?)", data];
        } else {
            return [data.t, data];
        }
    })) : undefined;
}

export async function getUrlAPI(url) {
    return await websocketToastIfError(socket.emitWithAck("get-url", url));
}

export async function addAPI(url, data) {
    await websocketFinishToast(socket.emitWithAck("add", { data: data, url: url }), "success");
}

export async function getAuditLog(params) {
    return await websocketToastIfError(socket.emitWithAck("auditLog", params));
}