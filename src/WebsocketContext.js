import {createContext} from "react";
import {io} from "socket.io-client";
import {
    websocketFinishToast,
    websocketPromiseToast,
    websocketToastIfError,
    websocketUpdateCallback
} from "./ToastUtils.js";

const socket = io("http://localhost:8080");
export const WebsocketContext = createContext(socket);
export const TableDataContext = createContext(null);

export async function getDbAPI(params){
    // return (await axiosToastIfError(axios.post("http://localhost:8080/api/get", params))).data;
    return await websocketToastIfError(socket.emitWithAck("get", params));
}

export function updateInfo(item) {
    // axiosFinishToast(axios.post("http://localhost:8080/api/update", {filter: {_id: item._id}}), "info");
    // websocketFinishToast(socket.emitWithAck("update", { _id: item._id }), "info");
    websocketPromiseToast(
        new Promise((resolve) => {
            socket.emit("update", { _id: item._id });
            socket.once("updateFinished", resolve);
        }),
        `Updating ${item.name}`,
        "info",
        (toastId) => socket.on("updateProgress", websocketUpdateCallback(toastId)),
        (toastId) => socket.off("updateProgress", websocketUpdateCallback(toastId, true))
    )
}

export function updateAll() {
    // axiosPromiseToast(axios.post("http://localhost:8080/api/update", {}), "Updating All", "info")
    websocketPromiseToast(
        new Promise((resolve) => {
            socket.emit("update", {});
            socket.once("updateFinished", resolve);
        }),
        "Updating All",
        "info",
        (toastId) => socket.on("updateProgress", websocketUpdateCallback(toastId)),
        (toastId) => socket.off("updateProgress", websocketUpdateCallback(toastId, true))
    )
}

export function updateListed(ids) {
    websocketPromiseToast(
        new Promise((resolve) => {
            socket.emit("update", { _id: { $in: ids } });
            socket.once("updateFinished", resolve);
        }),
        "Updating Listed",
        "info",
        (toastId) => socket.on("updateProgress", websocketUpdateCallback(toastId)),
        (toastId) => socket.off("updateProgress", websocketUpdateCallback(toastId, true))
    )
}

export async function setPinned(id, isPinned) {
    await socket.emitWithAck("edit", { data: { pinned: isPinned }, id: id });
}

export async function editAPI(id, data) {
    // axiosFinishToast(axios.post("http://localhost:8080/api/edit", { data: data, id: id }), "success");
    await websocketFinishToast(socket.emitWithAck("edit", { data: data, id: id }), "success");
}

export async function searchAPI(term, page = 0) {
    // const response = (await axiosToastIfError(axios.get("http://localhost:8080/api/search", { params: { term: term, page: page }}))).data;
    const response = await websocketToastIfError(socket.emitWithAck("search", { term: term, page: page }));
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
    // const response = (await axiosToastIfError(axios.get("http://localhost:8080/api/get", { params: { url: url }}))).data;
    return await websocketToastIfError(socket.emitWithAck("get-url", url));
}

export async function addAPI(url, data) {
    // await axiosFinishToast(axios.put("http://localhost:8080/api/add", { data: data, url: addUrl }), "success");
    await websocketFinishToast(socket.emitWithAck("add", { data: data, url: url }), "success");
}

export async function getAuditLog(params) {
    return await websocketToastIfError(socket.emitWithAck("auditLog", params));
}