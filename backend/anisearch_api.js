import {CookieJar, JSDOM} from "jsdom";
import axios from "axios";

axios.defaults.headers.common["User-Agent"] = "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0";

const httpUrlRegex = /^https?:\/\/[^\s<>"]*[^\s<>".,;:!?)]$/
const generalUrlRegex = /^https:\/\/www\.anisearch\.[^/]+\/anime\/(\d+),?([^/]*)?$/
const strictUrlRegex = /^https:\/\/www\.anisearch\.com\/anime\/(\d+),?([^/]*)?$/
const unitsForTypes = {
    "TV-Series": ["episode", "episodes"],
    "TV-Special": ["special", "specials"],
    "Bonus": ["bonus", "bonuses"],
    "Movie": ["movie", "movies"],
    "OVA": ["OVA", "OVAs"],
    "Web": ["video", "videos"],
    "CM": ["AD", "ADs"],
    "Unknown": ["?", "?"]
}
const publishStatusValues = {
    "Upcoming": "upcoming",
    "Ongoing": "ongoing",
    "Completed": "done",
    "Canceled": "abandoned"
}
const userDataKeys = [
    "name",
    "series",
    "seriesPart",
    "season",
    "status",
    "timestamp",
    "ownStatus",
    "filmId",
    "pinned"
]

let cookieJar = new CookieJar();
let ajax_token = undefined;
const cacheRenewMinutes = 30;
const requestPerMinuteMax = 25;
let cache = {};
let cacheTime = {};
let requestCounter = {earliestTime: 0, latestTime: 0, amount: 0};

const boolSchema = { "bsonType": "bool" };
const intSchema = { "bsonType": "int" };
const doubleSchema = { "bsonType": "number" };
const timeSchema = { "bsonType": "date" };
const stringSchema = { "bsonType": "string" };
const numberStringSchema = {
    "bsonType": "string",
    "pattern": "^\\d+$"
}
const urlSchema = {
    "bsonType": "string",
    "pattern": strictUrlRegex.source
}
const httpUrlSchema = {
    "bsonType": "string",
    "pattern": httpUrlRegex.source
}
const dateSchema = {
    "bsonType": "string",
    "pattern": "^(?:(?:\\d{2}\\.){0,2}\\d{4}|\\?)$",
}
const stringArraySchema = {
    "bsonType": "array",
    "items": stringSchema
};
const statusSchema = {
    "bsonType": "string",
    "enum": [ "ongoing", "queue", "done", "abandoned" ]
}
const publishStatusSchema = {
    "bsonType": "string",
    "enum": Object.values(publishStatusValues)
}
const languageSchema = {
    "bsonType": "object",
    "additionalProperties": false,
    "patternProperties": {
        "^[a-z]{2}$": {
            "bsonType": "object",
            "required": [ "status" ],
            "additionalProperties": false,
            "properties": {
                "status": publishStatusSchema,
                "title": stringSchema,
            }
        }
    },
}
const streamsSchema = {
    "bsonType": "object",
    "additionalProperties": false,
    "patternProperties": {
        [httpUrlRegex.source]: {
            "bsonType": "object",
            "required": [ "cover" ],
            "additionalProperties": false,
            "properties": {
                "cover": httpUrlSchema
            }
        }
    }
}
const coverSchema = {
    "bsonType": "string",
    "pattern": "^https:\\/\\/cdn.anisearch.com\\/images\\/anime\\/cover\\/\\d+\\/\\d+_600\\.webp$"
};
const relationsSchema = {
    "bsonType": "object",
    "additionalProperties": false,
    "patternProperties": {
        "^\\d+$": {
            "bsonType": "object",
            "required": [ "name", "cover", "type" ],
            "additionalProperties": false,
            "properties": {
                "name": stringSchema,
                "cover": coverSchema,
                "type": stringSchema,
            }
        }
    }
}
const allRelationsSchema = {
    "bsonType": "object",
    "additionalProperties": false,
    "patternProperties": {
        "^\\d+$": {
            "bsonType": "object",
            "required": [ "name", "cover" ],
            "additionalProperties": false,
            "properties": {
                "name": stringSchema,
                "cover": coverSchema,
            }
        }
    }
}
const ownStatusSchema = {
    "bsonType": "string",
    "enum": [ "unknown", "planned", "ongoing", "owned" ]
};
export const animeDataSchema = {
    "bsonType": "object",
    "required": [
        "_id",
        "url",
        "name",
        "aliases",
        "timePerUnit",
        "totalTime",
        "started",
        "finished",
        "genres",
        "tags",
        "studio",
        "staff",
        "volumeEstimated",
        "volume",
        "units",
        "publishStatus",
        "languages",
        "subLanguages",
        "dubLanguages",
        "streams",
        "cover",
        "relations",
        "allRelations",
        "lastUpdated",
        "series",
        "seriesPart",
        "season",
        "status",
        "timestamp",
        "ownStatus",
        "filmId",
        "pinned",
    ],
    "additionalProperties": false,
    "properties": {
        "_id": numberStringSchema,
        "url": urlSchema,
        "name": stringSchema,
        "aliases": stringArraySchema,
        "timePerUnit": stringSchema,
        "totalTime": stringSchema,
        "started": dateSchema,
        "finished": dateSchema,
        "genres": stringArraySchema,
        "tags": stringArraySchema,
        "studio": stringArraySchema,
        "staff": stringArraySchema,
        "volumeEstimated": boolSchema,
        "volume": intSchema,
        "units": stringSchema,
        "publishStatus": publishStatusSchema,
        "broadcast": stringSchema,
        "languages": languageSchema,
        "subLanguages": languageSchema,
        "dubLanguages": languageSchema,
        "streams": streamsSchema,
        "cover": coverSchema,
        "relations": relationsSchema,
        "allRelations": allRelationsSchema,
        "lastUpdated": timeSchema,
        "series": stringSchema,
        "seriesPart": intSchema,
        "season": doubleSchema,
        "status": statusSchema,
        "timestamp": intSchema,
        "ownStatus": ownStatusSchema,
        "filmId": intSchema,
        "pinned": boolSchema,
    }
};

function isRequestable() {
    const currentTime = Date.now();
    if ((currentTime - requestCounter.earliestTime) > 60000) {
        requestCounter.earliestTime = currentTime;
        requestCounter.latestTime = currentTime;
        requestCounter.amount = 0;
    }
    if (requestCounter.amount >= requestPerMinuteMax) {
        throw `Too Many Requests: Limit of ${requestPerMinuteMax} anisearch requests per minute exceeded!`
    } else {
        requestCounter.latestTime = currentTime;
        requestCounter.amount++;
    }
}

async function fillCookieJar() {
    if (!cookieJar?.store?.idx?.["anisearch.com"]?.["/"]?.session_database ||
        new Date(cookieJar?.store?.idx?.["anisearch.com"]?.["/"]?.session_database.toString().replace(/^.*Expires=([^;]*);.*$/, "$1")).getTime() <= Date.now()) {
        isRequestable();
        try {
            let dom = await JSDOM.fromURL("https://www.anisearch.com/anime/17452,oshi-no-ko", { cookieJar });
            ajax_token = dom.window.document.querySelector("#footer").getAttribute("data-token");
        } catch (e) {
            throw `Error while trying to get website to get search tokens: ${e}`;
        }
    }
}

export async function doSearch(term, page = 0) {
    await fillCookieJar();
    try {
        isRequestable();
        const formData = new FormData;
        formData.append("v", ajax_token); // Token
        formData.append("q", true); // IDK, but it's true
        formData.append("p", page); // Pages
        formData.append("t", term); // Search term
        let response = await axios.post(
            "https://www.anisearch.com/ajax/search/anime",
            formData,
            {
                timeout: 500,
                headers: {
                    "X-Requested-With": "XMLHttpRequest",
                    "Cookie": cookieJar.store.idx["anisearch.com"]["/"].session_database.toString().replace(/^.*(session_database=[^;]*);.*$/, "$1")
                }
            }
        );
        if (typeof response.data === "string")
            throw response.data;
        return response.data;
    } catch (e) {
        throw `Error while trying to get website: ${e}`;
    }
}

export function getIdFromURL(url) {
    if (url.startsWith("anisearch."))
        url = "www." + url;
    if (url.startsWith("www."))
        url = "https://" + url;
    if (/^\d+$/.test(url))
        url = "https://www.anisearch.com/anime/" + url;
    if (!generalUrlRegex.test(url))
        throw "Couldn't get the id from url: The URL is not of the required format";
    return url.replace(generalUrlRegex, "$1");
}

export async function getAnisearchURL(url) {
    if (url.startsWith("anisearch."))
        url = "www." + url;
    if (url.startsWith("www."))
        url = "https://" + url;
    if (/^\d+$/.test(url))
        url = "https://www.anisearch.com/anime/" + url;
    if (!generalUrlRegex.test(url))
        throw "The URL is not of the required format";

    // Switch to the english (.com) website if not already the case
    if (!url.startsWith("https://www.anisearch.com")) {
        isRequestable();
        try {
            let dom = await JSDOM.fromURL(url);
            url = dom.window.document.querySelector("head link[rel='alternate'][hreflang='en']").getAttribute("href");
        } catch (e) {
            throw `Error while trying to get website: ${e}`;
        }
    }
    if (!strictUrlRegex.test(url))
        throw "The URL is not of the required format";
    return url;
}

export function isUserDataValid(userData) {
    return Object.keys(userData).every(key => userDataKeys.includes(key));
}

export async function getAnimeData(url, userData = {}) {
    const id = getIdFromURL(url);
    if (!isUserDataValid(userData))
        throw "The user data has the wrong format " + userDataKeys;
    if (!("pinned" in userData))
        userData.pinned = false;
    if (id in cache && id in cacheTime && (Date.now() - cacheTime[id]) / 60000 < cacheRenewMinutes) {
        let cacheProperties = cache[id];
        if (!Array.isArray(cacheProperties.name))
            delete userData.name;
        if ("timestamp" in userData && typeof userData.timestamp === "string")
            userData.timestamp = parseInt(userData.timestamp);
        if ("seriesPart" in userData && typeof userData.seriesPart === "string")
            userData.seriesPart = parseInt(userData.seriesPart);
        if ("season" in userData && typeof userData.season === "string")
            userData.season = Number(userData.season);
        if ("filmId" in userData && typeof userData.filmId === "string")
            userData.filmId = parseInt(userData.filmId);
        for (const [key, value] of Object.entries(userData)) {
            cacheProperties[key] = value;
        }
        return cacheProperties;
    }
    if (id in cache)
        delete cache[id];
    if (id in cacheTime)
        delete cacheTime[id];
    if (!strictUrlRegex.test(url))
        url = await getAnisearchURL(url);

    isRequestable();
    let document;
    try {
        let dom = await JSDOM.fromURL(url);
        document = dom.window.document;
        url = document.querySelector("head link[rel='alternate'][hreflang='en']").getAttribute("href");
    } catch (e) {
        throw `Error while trying to get website: ${e}`;
    }
    let scriptJson = JSON.parse(document.querySelector("head script[type='application/ld+json']").innerHTML);
    let informationList = document.querySelector("ul.xlist.row.simple.infoblock");
    let properties = {};
    // _id
    properties._id = getIdFromURL(scriptJson["@id"]);
    // url
    properties.url = url;
    // name
    properties.name = document.querySelector("meta[property='og:title']").getAttribute("content");
    if (!document.querySelector("div.title[lang='en']")) {
        properties.name = [];
        document.querySelectorAll("div.title strong.f16").forEach((titleElement) => properties.name.push(titleElement.innerHTML));
        if (document.querySelector("div.synonyms"))
            document.querySelector("div.synonyms").childNodes.forEach((synonym) => {
                if (synonym.nodeType !== synonym.TEXT_NODE) {
                    if (synonym.classList.contains("header"))
                        return;
                }
                synonym = synonym.textContent.trim();
                if (!synonym)
                    return;
                if (synonym.startsWith(","))
                    synonym = synonym.slice(1).trim();
                if (synonym.endsWith(","))
                    synonym = synonym.slice(0, -1).trim();
                properties.name.push(synonym);
            });
    }
    // aliases
    properties.aliases = [];
    // timePerUnit & totalTime
    let typeDiv = informationList.children[0].querySelector("div.type");
    if (typeDiv.querySelector("i")) {
        let timeTag = typeDiv.querySelector("i time");
        properties.timePerUnit = timeTag ? timeTag.innerHTML : "?";
        let totalTime = typeDiv.querySelector("i span#totalRuntime");
        properties.totalTime = totalTime ? totalTime.innerHTML.replace(/^.*Total: /, "").trim() : properties.timePerUnit;
    } else {
        properties.timePerUnit = "?";
        properties.totalTime = "?";
    }
    // started & finished
    let released = informationList.children[0].querySelector("div.released").childNodes[1].textContent.trim();
    if (released.includes(" ‑ ")) {
        let dates = released.split(" ‑ ");
        properties.started = dates[0].trim();
        properties.finished = dates[1].trim();
    } else if (released === "?") {
        properties.started = "?";
        properties.finished = "?";
    } else {
        properties.started = released;
        properties.finished = released;
    }
    // genres
    if ("genre" in scriptJson) {
        properties.genres = scriptJson.genre;
    } else {
        properties.genres = ["?"];
    }
    // tags
    let tagsList = document.querySelectorAll("section#genres-tags ul.cloud>li>a.gt");
    if (tagsList.length !== 0) {
        properties.tags = [];
        for (const tag of tagsList) {
            properties.tags.push(tag.textContent);
        }
    } else {
        properties.tags = ["?"];
    }
    // studio
    let companyDiv = informationList.children[0].querySelector("div.company");
    if (companyDiv) {
        properties.studio = [];
        for (const company of companyDiv.children) {
            if (company.tagName !== "A")
                continue;
            properties.studio.push(company.innerHTML);
        }
    } else {
        properties.studio = ["?"];
    }
    // staff
    let creatorsDiv = informationList.children[0].querySelector("div.creators");
    if (creatorsDiv) {
        properties.staff = [];
        for (const creators of creatorsDiv.children) {
            if (creators.tagName !== "A")
                continue;
            properties.staff.push(creators.innerHTML);
        }
    } else {
        properties.staff = ["?"];
    }
    // volumeEstimated & volume
    properties.volumeEstimated = typeDiv.querySelector("span.issue-info.showpop") !== null;
    properties.volume = "numberOfEpisodes" in scriptJson ? Number(scriptJson.numberOfEpisodes) : -1;
    // units
    let typeName = typeDiv.childNodes[1].textContent.split(",")[0].trim();
    if (typeName in unitsForTypes) {
        properties.units = unitsForTypes[typeName][properties.volume === 1 ? 0 : 1];
    } else {
        properties.units = "?";
        console.warn(`Unknown Units Type: ${typeName} (${url})`);
    }
    // publishStatus
    let publishStatus = informationList.children[0].querySelector("div.status").childNodes[1].textContent.trim();
    if (publishStatus in publishStatusValues) {
        properties.publishStatus = publishStatusValues[publishStatus];
    } else {
        properties.publishStatus = "?";
        console.warn(`Unknown Publish Status: ${publishStatus} (${url})`);
    }
    // broadcast
    let broadcastDiv = informationList.children[0].querySelector("div.broadcast");
    if (broadcastDiv) {
        properties.broadcast = broadcastDiv.childNodes[1].textContent;
    }
    // aliases & langInfo (languages, dubLanguages, subLanguages)
    properties.languages = {};
    properties.dubLanguages = {};
    properties.subLanguages = {};
    for (const langInfo of informationList.children) {
        let titleDiv = langInfo.querySelector("div.title");
        if (!titleDiv)
            continue;
        let languageCode = titleDiv.getAttribute("lang");
        let statusDiv = langInfo.querySelector("div.status");
        if (!statusDiv)
            continue;
        let dubbed = statusDiv.querySelector("a.dubbed");
        let status = statusDiv.childNodes[1].textContent.trim();
        if (status in publishStatusValues) {
            status = publishStatusValues[status];
        } else {
            status = "?";
            console.warn(`Unknown Publish Status: ${status} (${url})`);
        }
        let languageData = { status: status }
        let titleTag = titleDiv.querySelector("strong.f16");
        if (titleTag) {
            properties.aliases.push(titleTag.textContent);
            languageData.title = titleTag.textContent;
        }
        properties.languages[languageCode] = languageData;
        if (dubbed) {
            properties.dubLanguages[languageCode] = languageData;
        } else if (langInfo !== informationList.children[0]) {
            properties.subLanguages[languageCode] = languageData;
        }
    }
    properties.aliases = [...new Set(properties.aliases)];
    // streams
    let streamsList = document.querySelectorAll("section#streams ul>li>a");
    properties.streams = {};
    for (const streamElement of streamsList) {
        let streamUrl = streamElement.getAttribute("href")
            .replace(/[?&]tag=anisearch\.usa-20/, "")
            .replace(/[?&]tag=anisearch\.us-20/, "");
        if (!httpUrlRegex.test(streamUrl)) {
            console.warn(`Not saving stream url "${streamUrl}", because it isn't a http(s) url (${url})`);
            continue;
        }
        properties.streams[streamUrl] = {
            cover: streamElement.querySelector("img.o-cover").getAttribute("src")
        };
    }
    // cover
    properties.cover = "https://cdn.anisearch.com/images/anime/cover/" + Math.floor(properties._id / 1000) + "/" + properties._id + "_600.webp"
    // relations, allRelations
    Object.assign(properties, await getRelations(url));
    // lastUpdated
    properties.lastUpdated = new Date();

    cache[id] = {...properties};
    cacheTime[id] = Date.now();

    // userData (name, series, seriesPart, season, status & timestamp, ownStatus & filmId)
    if (!Array.isArray(properties.name))
        delete userData.name;
    if ("timestamp" in userData && typeof userData.timestamp === "string")
        userData.timestamp = parseInt(userData.timestamp);
    if ("seriesPart" in userData && typeof userData.seriesPart === "string")
        userData.seriesPart = parseInt(userData.seriesPart);
    if ("season" in userData && typeof userData.season === "string")
        userData.season = Number(userData.season);
    if ("filmId" in userData && typeof userData.filmId === "string")
        userData.filmId = parseInt(userData.filmId);
    for (const [key, value] of Object.entries(userData)) {
        properties[key] = value;
    }
    return properties;
}

export async function updateAnimeData(oldData) {
    return getAnimeData("url" in oldData ? oldData.url : oldData._id, Object.fromEntries(Object.entries(oldData).filter(([key]) => userDataKeys.includes(key))));
}

export async function getRelations(url) {
    const id = getIdFromURL(url);
    if (!strictUrlRegex.test(url))
        url = await getAnisearchURL(url);
    url += "/relations?show=overall"
    isRequestable();
    let document;
    try {
        let dom = await JSDOM.fromURL(url);
        document = dom.window.document;
    } catch (e) {
        throw `Error while trying to get website: ${e}`;
    }
    let relations = {};
    document.querySelectorAll("#relations_anime li").forEach((titleElement) => {
        let element = titleElement.querySelector("a");
        let id = getIdFromURL("https://www.anisearch.com/" + element.getAttribute("href"));
        relations[id] = {
            name: element.querySelector("span.title").innerHTML,
            cover: "https://cdn.anisearch.com/images/anime/cover/" + Math.floor(id / 1000) + "/" + id + "_600.webp",
            type: titleElement.querySelector("div.header").innerHTML,
        };
    });
    let allRelations = {};
    if (document.getElementById("flowchart")) {
        const dataGraph = JSON.parse(document.getElementById("flowchart").getAttribute("data-graph"));
        Object.keys(dataGraph.nodes.anime).forEach(relationKey => {
            let relationId = relationKey.slice(1);
            if (relationId === id)
                return;
            let title = dataGraph.nodes.anime[relationKey].title;
            allRelations[relationId] = {
                name: title.slice(0, title.indexOf("<span>")),
                cover: "https://cdn.anisearch.com/images/anime/cover/" + Math.floor(Number(relationId) / 1000) + "/" + relationId + "_600.webp",
            };
        });
    }
    return { relations: relations, allRelations: allRelations };
}