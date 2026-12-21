const express = require("express");
const cors = require("cors");
const { MongoClient } = require("mongodb");
const {getAnisearchURL, updateAnisearchData, isUserDataValid, getAnisearchData, doSearch, anisearchDataSchema} = require("./anisearch_api");
const _ = require('lodash');
const { setTimeout } = require("node:timers/promises");
const { createServer } = require("http");
const { Server } = require("socket.io");
const cron = require("node-cron");
const {capitalizeFirstLetter, getTypeIdFromAnisearchURL} = require("../common/utils");
const {mediaTypes} = require("../common/constants");

const app = express();
const corsOptions = {
    origin: ["http://localhost:5173", "http://localhost:4173"],
};
const mongoUrl = "mongodb://localhost:27017";
const mongoClient = new MongoClient(mongoUrl);
const timeAfterLastUpdateMs = 12 * 60 * 60 * 1000;
const auditLogMergeMsTime = 12 * 60 * 60 * 1000;
const auditLogSchema = {
    "bsonType": "object",
    "required": [
        "_id",
        "entryId",
        "time",
        "reason",
        "difference",
    ],
    "additionalProperties": false,
    "properties": {
        "_id": { "bsonType": "objectId" },
        "entryId": {
            "bsonType": "string",
            "pattern": "^\\d+$"
        },
        "time": { "bsonType": "date" },
        "reason": {
            "bsonType": "string",
            "enum": [ "update", "edit", "add" ]
        },
        "difference": { "bsonType": "object" },
    }
};
for (const collectionName of mediaTypes) {
    configureCollections(collectionName)
}
async function configureCollections(name) {
    try {
        const db = mongoClient.db("cards_lists");
        let collections = await db.listCollections({ name: name }, { nameOnly: true }).toArray();
        if (collections.length === 0) {
            await db.createCollection(name, {
                validator: {"$jsonSchema": anisearchDataSchema},
                validationLevel: "strict",
                validationAction: "error"
            });
        } else {
            await db.command({
                collMod: name,
                validator: {"$jsonSchema": anisearchDataSchema},
                validationLevel: "strict",
                validationAction: "error"
            });
        }
        await db.collection(name).createIndex({ "lastUpdated": 1 });
        collections = await db.listCollections({ name: `${name}_audit_log` }, { nameOnly: true }).toArray();
        if (collections.length === 0) {
            await db.createCollection(`${name}_audit_log`, {
                validator: {"$jsonSchema": auditLogSchema},
                validationLevel: "strict",
                validationAction: "error"
            });
        } else {
            await db.command({
                collMod: `${name}_audit_log`,
                validator: {"$jsonSchema": auditLogSchema},
                validationLevel: "strict",
                validationAction: "error"
            });
        }
        await db.collection(`${name}_audit_log`).createIndex({
            "entryId": 1,
            "reason": 1,
            "time": -1,
        });
    } catch (e) {
        console.error(`Failed to configure ${name} collection: ${e.stack ?? e}`);
        if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
    }
}

app.use(cors(corsOptions));
app.use(express.json());

const httpServer = createServer(app);
const wsServer = new Server(httpServer, {cors: corsOptions})

function getChanges(object1, object2) {
    if (object1 === object2) return {};
    if (
        typeof object1 !== 'object' || object1 === null ||
        typeof object2 !== 'object' || object2 === null ||
        Array.isArray(object1) !== Array.isArray(object2)
    ) {
        return [object1, object2];
    }

    if (Array.isArray(object1)) {
        const set1 = new Set(object1);
        const set2 = new Set(object2);
        const removed = [...set1.difference(set2)];
        const added = [...set2.difference(set1)];
        if (removed.length === 0 && added.length === 0) return undefined;
        return [removed, added];
    }

    const diff = {};
    for (const key of new Set([...Object.keys(object1), ...Object.keys(object2)])) {
        if (!(key in object1)) {
            diff[key] = [undefined, object2[key]];
        } else if (!(key in object2)) {
            diff[key] = [object1[key], undefined];
        } else {
            const subDiff = getChanges(object1[key], object2[key]);
            if (subDiff !== undefined && (Array.isArray(subDiff) || Object.keys(subDiff).length > 0)) {
                diff[key] = subDiff;
            }
        }
    }
    return diff;
}

const applySetDiff = (set, diff) => new Set(set).difference(new Set(diff[0])).union(new Set(diff[1]));
const isSetDiff = (diff) => Array.isArray(diff[0]) && Array.isArray(diff[1]);
function mergeDiffs(oldDiff, newDiff) {
    if (Array.isArray(oldDiff) && Array.isArray(newDiff)) {
        const oldIsSetDiff = isSetDiff(oldDiff);
        const newIsSetDiff = isSetDiff(newDiff);
        if (oldIsSetDiff && newIsSetDiff) {
            const removed = [...applySetDiff(oldDiff[0], [newDiff[1], newDiff[0]])];
            const added = [...applySetDiff(oldDiff[1], newDiff)];
            if (removed.length === 0 && added.length === 0) return undefined;
            return [removed, added];
        }
        if (!oldIsSetDiff && newIsSetDiff) {
            if (Array.isArray(oldDiff[1]))
                return [oldDiff[0], [...applySetDiff(oldDiff[1], newDiff)]];
            else
                throw new TypeError("Can't merge diffs. New diff is set change, but old diff doesn't provide set to change");
        }
        if (oldIsSetDiff && !newIsSetDiff) {
            if (Array.isArray(newDiff[0]))
                return [[...applySetDiff(newDiff[0], [oldDiff[1], oldDiff[0]])], newDiff[1]];
            else
                throw new TypeError("Can't merge diffs. Old diff is set change, but new diff doesn't provide set to change");
        }
        const oldestVal = oldDiff[0];
        const newestVal = newDiff[1];
        if (oldestVal === newestVal) return undefined;
        return [oldestVal, newestVal];
    }

    if (!Array.isArray(oldDiff) && Array.isArray(newDiff)) {
        const trueOldBranch = reconstructBranch(newDiff[0], oldDiff, "old");
        const newestVal = newDiff[1];
        return trueOldBranch === newestVal ? undefined : [trueOldBranch, newestVal];
    }

    if (Array.isArray(oldDiff) && !Array.isArray(newDiff)) {
        const oldestVal = oldDiff[0];
        const trueNewBranch = reconstructBranch(oldDiff[1], newDiff, "new");
        return oldestVal === trueNewBranch ? undefined : [oldestVal, trueNewBranch];
    }

    const merged = {};
    for (const key of new Set([...Object.keys(oldDiff), ...Object.keys(newDiff)])) {
        if (!(key in oldDiff)) {
            merged[key] = newDiff[key];
        } else if (!(key in newDiff)) {
            merged[key] = oldDiff[key];
        } else {
            const subMerge = mergeDiffs(oldDiff[key], newDiff[key]);
            if (subMerge !== undefined && (Array.isArray(subMerge) || Object.keys(subMerge).length > 0)) {
                merged[key] = subMerge;
            }
        }
    }
    return merged;
}

function reconstructBranch(snapshot, diff, direction) {
    if (typeof snapshot !== "object" || snapshot === null)
        throw new TypeError(`Can't reconstruct branch. Expected snapshot to be an object, but is "${typeof snapshot}"`);

    const clone = structuredClone(snapshot);
    const index = direction === "old" ? 0 : 1;

    for (const key of Object.keys(diff)) {
        const change = diff[key];
        if (Array.isArray(change)) {
            if (isSetDiff(change)) {
                if (!Array.isArray(clone[key]))
                    throw new TypeError(`Can't reconstruct branch. Diff is set change, but snapshot doesn't provide set to change at key "${key}"`);
                clone[key] = [...applySetDiff(clone[key], [change[1-index], change[index]])];
            } else {
                if (change[index] === undefined) {
                    delete clone[key];
                } else {
                    clone[key] = structuredClone(change[index]);
                }
            }
        } else if (typeof change === "object" && change !== null) {
            clone[key] = reconstructBranch(clone[key] ?? {}, change, direction);
        }
    }

    return clone;
}

async function recordAudit(type, entryId, reason, changes) {
    const collection = mongoClient.db("cards_lists").collection(`${type}_audit_log`);
    const mergeableEntries = await collection.find({
        entryId: entryId,
        reason: reason,
        time: { $gte: new Date(Date.now() - auditLogMergeMsTime) },
    }).sort({ time: -1 }).toArray();
    let mergedChanges = changes;
    if (mergeableEntries.length > 0) {
        try {
            for (let oldEntry of mergeableEntries) {
                mergedChanges = mergeDiffs(oldEntry.difference, mergedChanges);
            }
        } catch (e) {
            console.error(`Merging audit entries failed: ${e.stack ?? e}`);
            mergedChanges = changes;
        }
        await collection.deleteMany({ _id: { $in: mergeableEntries.map(entry => entry._id) }});
    }
    if (Object.keys(mergedChanges).length > 0 || reason === "add") {
        await collection.insertOne({
            entryId: entryId,
            time: new Date(),
            reason: reason,
            difference: mergedChanges,
        });
    }
}

async function get(params) {
    if (params === null || typeof params !== 'object' || Array.isArray(params))
        throw {status: 400, message: "Invalid get parameters"};
    if ("url" in params) {
        try {
            params.url = await getAnisearchURL(params.url);
        } catch (e) {
            if (typeof e === "string" && e.startsWith("Too Many Requests"))
                throw { status: 429, message: e };
            throw { status: 400, message: e };
        }
        try {
            const [type, id] = getTypeIdFromAnisearchURL(params.url);
            const collection = mongoClient.db("cards_lists").collection(type);
            let data = await collection.findOne({_id: id});
            if (data) {
                data.fromDB = true;
            } else {
                data = await getAnisearchData(params.url);
                if (Object.keys(data.relations[type] ?? {}).length) {
                    let relations = [];
                    for (const relationId in data.relations[type]) {
                        if (data.relations[type][relationId].type === "Prequel")
                            relations.push(relationId);
                    }
                    if (!relations.length) relations = Object.keys(data.relations[type]);
                    const dbRelation = await collection.findOne(
                        {_id: {$in: relations}},
                        {projection: {series: true, seriesPart: true, season: true}}
                    );
                    if (dbRelation) {
                        if (data.relations[type][dbRelation._id].type === "Prequel") {
                            data.seriesPart = Number(dbRelation.seriesPart) + 1;
                            data.season = Number(dbRelation.season) + 1;
                        }
                        data.series = dbRelation.series;
                    }
                } else {
                    const dbRelation = await collection.findOne(
                        {_id: {$in: Object.keys(data.allRelations[type] ?? {})}},
                        {projection: {series: true}}
                    );
                    if (dbRelation)
                        data.series = dbRelation.series;
                }
            }
            return data;
        } catch (e) {
            if (typeof e === "string" && e.startsWith("Too Many Requests"))
                throw { status: 429, message: e };
            console.error(`Error occurred while trying to get data from url: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to get data from url: ${e}` };
        }
    } else if ("filter" in params && "type" in params && mediaTypes.includes(params.type)) {
        const options = "options" in params ? params.options : {};
        const sort = "sort" in params ? params.sort : { name: 1 };
        const projection = "projection" in params ? params.projection : {};
        try {
            const collection = mongoClient.db("cards_lists").collection(params.type);
            const cursor = await collection.find(params.filter, options)
                .sort(sort)
                .project(projection);
            if ("pageSize" in params && "page" in params) {
                cursor.skip(params.page * params.pageSize).limit(params.pageSize);
            }
            const result = await cursor.toArray();
            return result;
        } catch (e) {
            console.error(`Error occurred while trying to get ${params.type} data from database: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to get ${params.type} data from database: ${e}` };
        }
    } else {
        throw {status: 400, message: "Invalid get parameters"};
    }
}

async function has(params) {
    if (params === null || typeof params !== 'object' || Array.isArray(params))
        throw {status: 400, message: "Invalid has parameters"};
    if ("url" in params) {
        try {
            const [type, id] = getTypeIdFromAnisearchURL(params.url);
            const collection = mongoClient.db("cards_lists").collection(type);
            return await collection.findOne({_id: id}) !== null;
        } catch (e) {
            console.error(`Error occurred while checking if data exists for url: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while checking if data exists for url: ${e}` };
        }
    } else {
        throw { status: 400, message: "Invalid has parameters" };
    }
}

let updating = false;
async function update(params, waitCallback = undefined, updateProgress = undefined) {
    if (params === null || typeof params !== 'object' || Array.isArray(params) || !("type" in params) || !(mediaTypes.includes(params.type)))
        throw {status: 400, message: "Invalid update parameters"};
    if (updating)
        throw { status: 503, message: "Update is already in process" };
    updating = true;
    try {
        let updates = {acknowledged: 0, not_acknowledged: 0, number: 0, updates: [], differences: {}, names: {}};
        const collection = mongoClient.db("cards_lists").collection(params.type);
        params.filter = Object.assign(params.filter ?? {}, { lastUpdated: { $lte: new Date(Date.now() - timeAfterLastUpdateMs) } })
        const cursor = await collection.find("filter" in params ? params.filter : {});
        const count = await collection.countDocuments("filter" in params ? params.filter : {});
        for await (const data of cursor) {
            if (updateProgress)
                updateProgress(`${updates.number}/${count}: Updating "${data.name}"`);
            let updateTries = 0;
            let newData;
            while (!newData) {
                if (updateTries > 10)
                    throw "Updating failed after retrying 10 times";
                updateTries++;
                try {
                    newData = await updateAnisearchData(data);
                } catch (e) {
                    if (typeof e !== "string" || !e.startsWith("Too Many Requests"))
                        console.error(`Error while updating "${data.name}": ${e.stack ?? e}`)
                    if (waitCallback)
                        waitCallback(e, `${updates.number}/${count}`);
                    await setTimeout(15000);
                }
            }
            if (!_.isEqual({...newData, lastUpdated: 0}, {...data, lastUpdated: 0})) {
                const result = await collection.replaceOne({_id: data._id}, newData);
                if (result.acknowledged) {
                    updates.acknowledged++;
                    updates.updates.push(newData);
                    let difference = getChanges(data, newData);
                    if ("lastUpdated" in difference)
                        delete difference.lastUpdated;
                    wsServer.emit("refresh", [newData]);
                    await recordAudit(params.type, newData._id, "update", difference);
                    if (Object.keys(difference).length) {
                        updates.differences[newData._id] = difference;
                        updates.names[newData._id] = newData.name;
                    }
                } else {
                    updates.not_acknowledged++;
                    console.error(`Update to ${newData.name} (${newData._id}) was not acknowledged`)
                }
            } else {
                await collection.updateOne({ _id: data._id }, { $set: {lastUpdated: newData.lastUpdated}}, { upsert: false });
            }
            updates.number++;
        }
        let message = updates.acknowledged > 1 ? `${updates.acknowledged} entries updated` : updates.acknowledged > 0 ? `${updates.updates[0].name} updated` : "Nothing to update";
        if (updates.not_acknowledged > 0) {
            message += ` (${updates.not_acknowledged} entries updatable, but not acknowledged)`;
        }
        return message;
    } catch (e) {
        console.error(`Error occurred while trying to update ${params.type} data: ${e.stack ?? e}`);
        if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
        throw { status: 500, message: `Error occurred while trying to update ${params.type} data: ${e}` };
    } finally {
        updating = false;
    }
}

async function edit(params) {
    if (params === null || typeof params !== 'object' || Array.isArray(params))
        throw {status: 400, message: "Invalid edit parameters"};
    if ("id" in params && "type" in params && mediaTypes.includes(params.type) && "data" in params && isUserDataValid(params.data)) {
        const userData = params.data;
        try {
            if ("timestamp" in userData && typeof userData.timestamp === "string")
                userData.timestamp = parseInt(userData.timestamp);
            if ("seriesPart" in userData && typeof userData.seriesPart === "string")
                userData.seriesPart = parseInt(userData.seriesPart);
            if ("season" in userData && typeof userData.season === "string")
                userData.season = Number(userData.season);
            if ("filmId" in userData && typeof userData.filmId === "string")
                userData.filmId = parseInt(userData.filmId);

            const collection = mongoClient.db("cards_lists").collection(params.type);
            const oldData = await collection.findOne({ _id: params.id });
            const result = await collection.updateOne({ _id: params.id }, { $set: userData }, { upsert: false });
            if (result.acknowledged) {
                wsServer.emit("refresh", [Object.assign({_id: params.id, type: params.type}, userData)]);
                await recordAudit(params.type, params.id, "edit", getChanges(oldData, Object.assign({}, oldData, userData)));
                return "Changes were successfully saved";
            } else {
                throw "Update was not acknowledged";
            }
        } catch (e) {
            console.error(`Error occurred while trying to edit ${params.type} ${params.id}: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to edit ${params.type} ${params.id}: ${e}` };
        }
    } else {
        throw { status: 400, message: "Incorrect edit parameters" };
    }
}

async function add(params) {
    if (params === null || typeof params !== 'object' || Array.isArray(params))
        throw {status: 400, message: "Invalid add parameters"};
    if ("url" in params && "data" in params) {
        try {
            const [type, id] = getTypeIdFromAnisearchURL(params.url);
            const collection = mongoClient.db("cards_lists").collection(type);
            if (await collection.findOne({_id: id})) {
                throw { status: 409, message: `${capitalizeFirstLetter(type)} Data already exists` };
            }
            const data = await getAnisearchData(params.url, params.data);
            const result = await collection.insertOne(data);
            if (result.acknowledged) {
                wsServer.emit("refresh", [data]);
                await recordAudit(type, data._id, "add", {});
                return `${capitalizeFirstLetter(type)} was successfully added`;
            } else {
                throw "Insertion was not acknowledged";
            }
        } catch (e) {
            if (typeof e === "object" && "status" in e && "message" in e)
                throw e;
            if (typeof e === "string" && e.startsWith("Too Many Requests"))
                throw { status: 429, message: e };
            console.error(`Error occurred while trying to add ${params.url}: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to add ${params.url}: ${e}` };
        }
    } else {
        throw { status: 400, message: "Incorrect add parameters" };
    }
}

async function search(params) {
    if (params === null || typeof params !== 'object' || Array.isArray(params))
        throw {status: 400, message: "Invalid search parameters"};
    if ("term" in params && "type" in params && mediaTypes.includes(params.type)) {
        const page = "page" in params ? params.page : 0;
        try {
            return await doSearch(params.term, params.type, page);
        } catch (e) {
            if (typeof e === "object" && "status" in e && "message" in e)
                throw e;
            if (typeof e === "string" && e.startsWith("Too Many Requests"))
                throw { status: 429, message: e };
            console.error(`Error occurred while trying to search for ${params.type} ${params.term}: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to search for ${params.type} ${params.term}: ${e}` };
        }
    } else {
        throw { status: 400, message: "Incorrect search parameters" };
    }
}

async function auditLog(params) {
    if ("type" in params && mediaTypes.includes(params.type)) {
        const filter = "filter" in params ? params.filter : {};
        const options = "options" in params ? params.options : {};
        const sort = "sort" in params ? params.sort : {time: -1};
        const projection = "projection" in params ? params.projection : {};
        try {
            const collection = mongoClient.db("cards_lists").collection(`${params.type}_audit_log`);
            const cursor = await collection.find(filter, options)
                .sort(sort)
                .project(projection);
            if ("pageSize" in params && "page" in params) {
                cursor.skip(params.page * params.pageSize).limit(params.pageSize);
            }
            return await cursor.toArray();
        } catch (e) {
            console.error(`Error occurred while trying to get ${params.type} audit log from database: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw {status: 500, message: `Error occurred while trying to get ${params.type} audit log from database: ${e}`};
        }
    } else {
        throw { status: 400, message: "Incorrect auditLog parameters" };
    }
}

wsServer.on("connection", (socket) => {
    console.log("User connected: ", socket.id);
    socket.on("disconnect", (reason) => {
        console.log(`User ${socket.id} disconnected. Reason: ${reason}`);
    });

    for (const type of mediaTypes) {
        mongoClient.db("cards_lists").collection(type)
            .findOne({}, {sort: {lastUpdated: -1}})
            .then((data) => {
                if (!data) return;
                if ((Date.now() - data.lastUpdated) / 86400000 > 7) {
                    console.log("Running auto update all");
                    update({ type: type },
                        (e, updates) => wsServer.emit("updateProgress", `${updates}: ${e}`),
                        (updateProgress) => wsServer.emit("updateProgress", updateProgress)
                    ).then(
                        (result) => wsServer.emit("updateFinished", result),
                        (e) => {
                            if (e.status === 503 && e.message === "Update is already in process")
                                socket.emit("updateProgress", e.message);
                            else
                                wsServer.emit("updateFinished", e);
                        }
                    );
                }
            });
    }

    socket.on("get", (data, callback) => {
        get(data).then(
            (result) => callback(result),
            (e) => callback(e)
        );
    });
    socket.on("get-url", (data, callback) => {
        get({ url: data }).then(
            (result) => callback(result),
            (e) => callback(e)
        );
    });
    socket.on("get-db", (data, callback) => {
        const [type, id] = getTypeIdFromAnisearchURL(data);
        get({ filter: {_id: id}, type: type }).then(
            (result) => callback(result[0]),
            (e) => callback(e)
        );
    });
    socket.on("has", (data, callback) => {
        has({ url: data }).then(
            (result) => callback(result),
            (e) => callback(e)
        );
    });
    socket.on("update", (data) => {
        update(data ?? {},
            (e, updates) => wsServer.emit("updateProgress", `${updates}: ${e}`),
            (updateProgress) => wsServer.emit("updateProgress", updateProgress)
        ).then(
            (result) => wsServer.emit("updateFinished", result),
            (e) => {
                if (e.status === 503 && e.message === "Update is already in process")
                    socket.emit("updateProgress", e.message);
                else
                    wsServer.emit("updateFinished", e);
            }
        );
    });
    socket.on("edit", (data, callback) => {
        edit(data).then(
            (result) => callback(result),
            (e) => callback(e)
        );
    });
    socket.on("add", (data, callback) => {
        add(data).then(
            (result) => callback(result),
            (e) => callback(e)
        );
    });
    socket.on("search", (data, callback) => {
        search(data).then(
            (result) => callback(result),
            (e) => callback(e)
        )
    })
    socket.on("auditLog", (data, callback) => {
        auditLog(data ?? {}).then(
            (result) => callback(result),
            (e) => callback(e)
        )
    });
});

app.get("/api/get", (req, res) => {
    get(req.query).then(
        (result) => res.json(result),
        (e) => res.status(e.status).send(e.message)
    );
});

app.get("/api/has", (req, res) => {
    has(req.query).then(
        (result) => res.json(result),
        (e) => res.status(e.status).send(e.message)
    );
});

app.post("/api/get", (req, res) => {
    get(req.body).then(
        (result) => res.json(result),
        (e) => res.status(e.status).send(e.message)
    );
});

app.post("/api/update", (req, res) => {
    update(req.body, (e) => {
        if (!res.headersSent)
            res.status(202).send(`${e} Scheduled to retry after a delay.`)
    }).then((result) => {
        if (res.headersSent) {
            console.info(result);
        } else {
            res.status(200).send(result);
        }
    }, (e) => {
        if (!res.headersSent)
            res.status(e.status).send(e.message);
    });
});

app.post("/api/edit", (req, res) => {
    edit(req.body).then(
        (result) => res.status(200).send(result),
        (e) => res.status(e.status).send(e.message)
    );
});

app.post("/api/search", (req, res) => {
    search(req.body).then(
        (result) => res.status(200).send(result),
        (e) => res.status(e.status).send(e.message)
    )
});

app.put("/api/add", (req, res) => {
    add(req.body).then(
        (result) => res.status(201).send(result),
        (e) => res.status(e.status).send(e.message)
    );
});

httpServer.listen(8080, () => {
    console.log("Server started on port 8080");
});

cron.schedule("0 12 */4 * *", () => {
    console.log("Running cron auto update all");
    for (const type of mediaTypes) {
        update({ type: type },
            (e, updates) => wsServer.emit("updateProgress", `${updates}: ${e}`),
            (updateProgress) => wsServer.emit("updateProgress", updateProgress)
        ).then(
            (result) => wsServer.emit("updateFinished", result),
            (e) => {
                if (e.status !== 503 || e.message !== "Update is already in process")
                    wsServer.emit("updateFinished", e);
            }
        );
    }
})