import {CookieJar, JSDOM} from "jsdom";
import axios from "axios";
import {
    generalAnisearchUrlRegex,
    mediaTypes, ownStatusValues,
    publishStatusValues,
    statusValues,
    strictAnisearchUrlRegex
} from "../common/constants.js";
import {getTypeIdFromAnisearchURL} from "../common/utils.js";

axios.defaults.headers.common["User-Agent"] = "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0";

const httpUrlRegex = /^https?:\/\/[^\s<>"]*[^\s<>".,;:!?)]$/;
const unitsForTypes = {
    "TV-Series": ["episode", "episodes"],
    "TV-Special": ["special", "specials"],
    "Bonus": ["bonus", "bonuses"],
    "Movie": ["movie", "movies"],
    "OVA": ["OVA", "OVAs"],
    "Web": ["video", "videos"],
    "CM": ["AD", "ADs"],
    "Manga": ["manga", "manga"],
    "Manhwa": ["manhwa", "manhwa"],
    "Manhua": ["manhua", "manhua"],
    "Thai Comics": ["thai comic", "thai comics"],
    "Anime Comics": ["anime comic", "anime comics"],
    "Novel": ["novel", "novels"],
    "Light Novel": ["light novel", "light novels"],
    "Web Novel": ["web novel", "web novels"],
    "Webtoon": ["webtoon", "webtoons"],
    "Unknown": ["?", "?"]
};
const dubStatusValues = {
    "Planned": "upcoming",
    "Dubbed": null,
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
];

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
const numberUnknownSchema = {
    "bsonType": "string",
    "pattern": "^(?:\\d+\\+?|\\?)$"
};
const mediaTypeSchema = {
    "bsonType": "string",
    "enum": mediaTypes,
}
const urlSchema = {
    "bsonType": "string",
    "pattern": strictAnisearchUrlRegex.source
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
    "enum": statusValues,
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
    "pattern": "^https:\\/\\/cdn.anisearch.com\\/images\\/\\w+\\/cover\\/\\d+\\/\\d+_600\\.webp$"
};
const relationsIdSchema = {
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
const relationsSchema = {
    "bsonType": "object",
    "additionalProperties": false,
    "properties": Object.fromEntries(
        mediaTypes.map((type) => [type, relationsIdSchema])
    )
}
const allRelationsIdSchema = {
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
const allRelationsSchema = {
    "bsonType": "object",
    "additionalProperties": false,
    "properties": Object.fromEntries(
        mediaTypes.map((type) => [type, allRelationsIdSchema])
    )
}
const ownStatusSchema = {
    "bsonType": "string",
    "enum": ownStatusValues
};
export const anisearchDataSchema = {
    "bsonType": "object",
    "required": [
        "_id",
        "type",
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
        "type": mediaTypeSchema,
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
        "volumes": numberUnknownSchema,
        "chapters": numberUnknownSchema,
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

export async function doSearch(term, type, page = 0) {
    await fillCookieJar();
    try {
        isRequestable();
        const formData = new FormData;
        formData.append("v", ajax_token); // Token
        formData.append("q", true); // IDK, but it's true
        formData.append("p", page); // Pages
        formData.append("t", term); // Search term
        let response = await axios.post(
            `https://www.anisearch.com/ajax/search/${type}`,
            formData,
            {
                timeout: 2000,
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

export async function getAnisearchURL(url) {
    if (url.startsWith("anisearch."))
        url = "www." + url;
    if (url.startsWith("www."))
        url = "https://" + url;
    if (/^\w+\/\d+$/.test(url))
        url = "https://www.anisearch.com/" + url;
    if (!generalAnisearchUrlRegex.test(url))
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
    if (!strictAnisearchUrlRegex.test(url))
        throw "The URL is not of the required format";
    return url;
}

export function isUserDataValid(userData) {
    return Object.keys(userData).every(key => userDataKeys.includes(key));
}

export async function getAnisearchData(url, userData = {}) {
    const [type, id] = getTypeIdFromAnisearchURL(url);
    if (!isUserDataValid(userData))
        throw "The user data has the wrong format " + userDataKeys;
    if (!("pinned" in userData))
        userData.pinned = false;
    if (id in (cache[type] ?? {}) && id in (cache[type] ?? {}) && (Date.now() - cacheTime[type][id]) / 60000 < cacheRenewMinutes) {
        let cacheProperties = cache[type][id];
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
    if (type in cache && id in cache[type])
        delete cache[type][id];
    if (type in cache && id in cacheTime[type])
        delete cacheTime[type][id];
    if (!strictAnisearchUrlRegex.test(url))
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
    properties._id = getTypeIdFromAnisearchURL(scriptJson["@id"])[1];
    // type
    properties.type = type;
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
    // volumeEstimated & volume & volumes & chapters
    if ("numberOfEpisodes" in scriptJson) {
        properties.volumeEstimated = typeDiv.querySelector("span.issue-info.showpop") !== null;
        properties.volume = parseInt(scriptJson.numberOfEpisodes);
    } else {
        const [volumes, chapters] = informationList.children[0].querySelector("div.releases")
                                        .childNodes[1].textContent.trim().split(" / ");
        properties.volumes = volumes;
        properties.chapters = chapters;
        if (/^\d+\+?$/.test(chapters)) {
            properties.volumeEstimated = chapters.endsWith("+");
            properties.volume = parseInt(chapters.match(/^(\d+)\+?$/)[1]);
        } else if (/^\d+\+?$/.test(volumes)) {
            properties.volumeEstimated = volumes.endsWith("+");
            properties.volume = parseInt(volumes.match(/^(\d+)\+?$/)[1]);
        } else {
            properties.volumeEstimated = true;
            properties.volume = -1;
        }
    }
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
            let dubStatus = dubbed.children.length ? dubbed.children[0].textContent : dubbed.textContent;
            if (dubStatus in dubStatusValues) {
                properties.dubLanguages[languageCode] = {
                    ...languageData,
                    status: dubStatusValues[dubStatus] ?? status
                };
            } else {
                properties.dubLanguages[languageCode] = languageData;
                console.warn(`Unknown Dub Status: ${dubStatus} (${url})`);
            }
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
    properties.cover = `https://cdn.anisearch.com/images/${type}/cover/${Math.floor(properties._id / 1000)}/${properties._id}_600.webp`
    // relations, allRelations
    Object.assign(properties, await getAnisearchRelations(url));
    // lastUpdated
    properties.lastUpdated = new Date();

    if (!(type in cache))
        cache[type] = {};
    if (!(type in cacheTime))
        cacheTime[type] = {};
    cache[type][id] = {...properties};
    cacheTime[type][id] = Date.now();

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

export async function updateAnisearchData(oldData) {
    return getAnisearchData(oldData.url, Object.fromEntries(Object.entries(oldData).filter(([key]) => userDataKeys.includes(key))));
}

export async function getAnisearchRelations(url) {
    const [,id] = getTypeIdFromAnisearchURL(url);
    if (!strictAnisearchUrlRegex.test(url))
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
    document.querySelectorAll("#content-inner ul.covers>li").forEach((titleElement) => {
        let element = titleElement.querySelector("a");
        let [type, id] = getTypeIdFromAnisearchURL("https://www.anisearch.com/" + element.getAttribute("href"), false);
        if (!(mediaTypes.includes(type))) return;
        if (!(type in relations))
            relations[type] = {};
        relations[type][id] = {
            name: element.querySelector("span.title").innerHTML,
            cover: `https://cdn.anisearch.com/images/${type}/cover/` + Math.floor(id / 1000) + "/" + id + "_600.webp",
            type: titleElement.querySelector("div.header").innerHTML,
        };
    });
    let allRelations = {};
    if (document.getElementById("flowchart")) {
        const dataGraph = JSON.parse(document.getElementById("flowchart").getAttribute("data-graph"));
        for (let type of Object.keys(dataGraph.nodes)) {
            if (!(mediaTypes.includes(type))) continue;
            Object.keys(dataGraph.nodes[type]).forEach(relationKey => {
                let relationId = relationKey.slice(1);
                if (relationId === id)
                    return;
                let title = dataGraph.nodes[type][relationKey].title;
                if (!(type in allRelations))
                    allRelations[type] = {};
                allRelations[type][relationId] = {
                    name: title.slice(0, title.indexOf("<span>")),
                    cover: `https://cdn.anisearch.com/images/${type}/cover/` + Math.floor(Number(relationId) / 1000) + "/" + relationId + "_600.webp",
                };
            });
        }
    }
    return { relations: relations, allRelations: allRelations };
}