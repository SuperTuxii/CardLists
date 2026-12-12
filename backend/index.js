const express = require("express");
const cors = require("cors");
const { MongoClient } = require("mongodb");
const {getAnisearchURL, getIdFromURL, updateAnimeData, isUserDataValid, getAnimeData, doSearch, animeDataSchema} = require("./anisearch_api");
const _ = require('lodash');
const { setTimeout } = require("node:timers/promises");
const { createServer } = require("http");
const { Server } = require("socket.io");
const cron = require("node-cron");

const app = express();
const corsOptions = {
    origin: ["http://localhost:5173", "http://localhost:4173"],
};
const mongoUrl = "mongodb://localhost:27017";
const mongoClient = new MongoClient(mongoUrl);
configureCollections("anime");
async function configureCollections(name) {
    try {
        const db = mongoClient.db("cards_lists");
        let collections = await db.listCollections({ name: name }, { nameOnly: true }).toArray();
        if (collections.length === 0) {
            await db.createCollection(name, {
                validator: {"$jsonSchema": animeDataSchema},
                validationLevel: "strict",
                validationAction: "error"
            });
        } else {
            await db.command({
                collMod: name,
                validator: {"$jsonSchema": animeDataSchema},
                validationLevel: "strict",
                validationAction: "error"
            });
        }
    } catch (e) {
        console.error(`Failed to configure anime collection: ${e.stack ?? e}`);
        if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
    }
}

app.use(cors(corsOptions));
app.use(express.json());

const httpServer = createServer(app);
const wsServer = new Server(httpServer, {cors: corsOptions})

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
            const collection = mongoClient.db("cards_lists").collection("anime");
            let data = await collection.findOne({_id: getIdFromURL(params.url)});
            if (data) {
                data.fromDB = true;
            } else {
                data = await getAnimeData(params.url);
                let relations = await collection.find({_id: {$in: Object.keys(data.relations)}})
                    .sort({_id: 1})
                    .project({_id: true, series: true, seriesPart: true, season: true})
                    .toArray();
                for (const relation of relations) {
                    if (!(relation._id in data.relations)) continue;
                    data.relations[relation._id].inDB = true;
                }
                let allRelations = await collection.find({_id: {$in: Object.keys(data.allRelations)}})
                    .sort({_id: 1})
                    .project({_id: true, series: true, seriesPart: true, season: true})
                    .toArray();
                for (const relation of allRelations) {
                    if (!(relation._id in data.allRelations)) continue;
                    data.allRelations[relation._id].inDB = true;
                }
                if (relations.length) {
                    let relation = relations.find((relation) => data.relations[relation._id].type === "Prequel");
                    if (!relation) {
                        relation = relations[0];
                    } else {
                        data.seriesPart = Number(relation.seriesPart) + 1;
                        data.season = Number(relation.season) + 1;
                    }
                    data.series = relation.series;
                } else if (allRelations.length) {
                    data.series = allRelations[0].series;
                }
            }
            return data;
        } catch (e) {
            if (typeof e === "string" && e.startsWith("Too Many Requests"))
                throw { status: 429, message: e };
            console.error(`Error occurred while trying to get anime data from url: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to get anime data from url: ${e}` };
        }
    } else if ("filter" in params) {
        const options = "options" in params ? params.options : {};
        const sort = "sort" in params ? params.sort : { name: 1 };
        const projection = "projection" in params ? params.projection : {};
        try {
            const collection = mongoClient.db("cards_lists").collection("anime");
            const cursor = await collection.find(params.filter, options)
                .sort(sort)
                .project(projection);
            if ("pageSize" in params && "page" in params) {
                cursor.skip(params.page * params.pageSize).limit(params.pageSize);
            }
            const result = await cursor.toArray();
            if (params.resolveRelations) {
                for (const data of result) {
                    let relations = await collection.find({_id: {$in: Object.keys(data.relations)}})
                        .sort({_id: 1})
                        .project({_id: true, series: true, seriesPart: true, season: true})
                        .toArray();
                    for (const relation of relations) {
                        if (!(relation._id in data.relations)) continue;
                        data.relations[relation._id].inDB = true;
                    }
                    let allRelations = await collection.find({_id: {$in: Object.keys(data.allRelations)}})
                        .sort({_id: 1})
                        .project({_id: true, series: true, seriesPart: true, season: true})
                        .toArray();
                    for (const relation of allRelations) {
                        if (!(relation._id in data.allRelations)) continue;
                        data.allRelations[relation._id].inDB = true;
                    }
                }
            }
            return result;
        } catch (e) {
            console.error(`Error occurred while trying to get anime data from database: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to get anime data from database: ${e}` };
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
            const collection = mongoClient.db("cards_lists").collection("anime");
            return await collection.findOne({_id: getIdFromURL(params.url)}) !== null;
        } catch (e) {
            console.error(`Error occurred while checking if anime data exists for url: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while checking if anime data exists for url: ${e}` };
        }
    } else {
        throw { status: 400, message: "Invalid has parameters" };
    }
}

function getChanges(object1, object2) {
    const changes = {};
    for (let key of new Set([...Object.keys(object1), ...Object.keys(object2)])) {
        if (Array.isArray(object1[key]) && Array.isArray(object2[key])) {
            changes[key] = {add: [], remove: []};
            for (const value1 of object2[key]) {
                if (!object1[key].some((value2) => _.isEqual(value1, value2))) {
                    changes[key].add.push(value1);
                }
            }
            for (const value1 of object1[key]) {
                if (!object2[key].some((value2) => _.isEqual(value1, value2))) {
                    changes[key].remove.push(value1);
                }
            }
            if (!changes[key].add.length && !changes[key].remove.length)
                delete changes[key];
            else if (!changes[key].add.length)
                delete changes[key].add;
            else if (!changes[key].remove.length)
                delete changes[key].remove;
        } else {
            if (!_.isEqual(object1[key], object2[key])) {
                changes[key] = {from: object1[key], to: object2[key]};
            }
        }
    }
    return changes;
}

let updating = false;
async function update(params, waitCallback = undefined, updateProgress = undefined) {
    if (params === null || typeof params !== 'object' || Array.isArray(params))
        throw {status: 400, message: "Invalid update parameters"};
    if (updating)
        throw { status: 503, message: "Update is already in process" };
    updating = true;
    try {
        let updates = {acknowledged: 0, not_acknowledged: 0, number: 0, updates: [], differences: {}, names: {}};
        const collection = mongoClient.db("cards_lists").collection("anime");
        const cursor = await collection.find("filter" in params ? params.filter : {})
                                                            .sort({ lastUpdated: 1 });
        const count = await collection.countDocuments("filter" in params ? params.filter : {});
        for await (const data of cursor) {
            let msSinceLastUpdate = Date.now() - data.lastUpdated;
            if (msSinceLastUpdate >= 0 && msSinceLastUpdate < 12 * 60 * 60 * 1000) {
                if (updateProgress)
                    updateProgress(`${updates.number}/${count}: Skipping "${data.name}" (updated within 24h)`);
                continue;
            }
            if (updateProgress)
                updateProgress(`${updates.number}/${count}: Updating "${data.name}"`);
            let updateTries = 0;
            let newData;
            while (!newData) {
                if (updateTries > 10)
                    throw "Updating failed after retrying 10 times";
                updateTries++;
                try {
                    newData = await updateAnimeData(data);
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
        wsServer.emit("refresh", updates.updates);
        if (Object.keys(updates.differences).length)
            await mongoClient.db("cards_lists").collection("anime_updates").insertOne({
                time: Date.now(),
                differences: updates.differences,
                names: updates.names
            });
        return message;
    } catch (e) {
        console.error(`Error occurred while trying to update anime data: ${e.stack ?? e}`);
        if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
        throw { status: 500, message: `Error occurred while trying to update anime data: ${e}` };
    } finally {
        updating = false;
    }
}

async function updateHistory(params) {
    const filter = "filter" in params ? params.filter : {};
    const options = "options" in params ? params.options : {};
    const sort = "sort" in params ? params.sort : { time: -1 };
    const projection = "projection" in params ? params.projection : {};
    try {
        const collection = mongoClient.db("cards_lists").collection("anime_updates");
        const cursor = await collection.find(filter, options)
            .sort(sort)
            .project(projection);
        if ("pageSize" in params && "page" in params) {
            cursor.skip(params.page * params.pageSize).limit(params.pageSize);
        }
        return await cursor.toArray();
    } catch (e) {
        console.error(`Error occurred while trying to get anime update history from database: ${e.stack}`);
        if (e.errInfo) console.error(`Error info: ${e.errInfo}`);
        throw { status: 500, message: `Error occurred while trying to get anime update history from database: ${e}` };
    }
}

async function edit(params) {
    if (params === null || typeof params !== 'object' || Array.isArray(params))
        throw {status: 400, message: "Invalid edit parameters"};
    if ("id" in params && "data" in params && isUserDataValid(params.data)) {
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

            const collection = mongoClient.db("cards_lists").collection("anime");
            const result = await collection.updateOne({ _id: params.id }, { $set: userData }, { upsert: false });
            if (result.acknowledged) {
                wsServer.emit("refresh", [Object.assign({_id: params.id}, userData)]);
                return "Changes were successfully saved";
            } else {
                throw "Update was not acknowledged";
            }
        } catch (e) {
            console.error(`Error occurred while trying to edit anime ${params.id}: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to edit anime ${params.id}: ${e}` };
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
            const collection = mongoClient.db("cards_lists").collection("anime");
            if (await collection.findOne({_id: getIdFromURL(params.url)})) {
                throw { status: 409, message: "Anime Data already exists" };
            }
            const data = await getAnimeData(params.url, params.data);
            const result = await collection.insertOne(data);
            if (result.acknowledged) {
                wsServer.emit("refresh", [data]);
                return "Anime was successfully added";
            } else {
                throw "Insertion was not acknowledged";
            }
        } catch (e) {
            if (typeof e === "object" && "status" in e && "message" in e)
                throw e;
            if (typeof e === "string" && e.startsWith("Too Many Requests"))
                throw { status: 429, message: e };
            console.error(`Error occurred while trying to add anime ${params.url}: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to add anime ${params.url}: ${e}` };
        }
    } else {
        throw { status: 400, message: "Incorrect add parameters" };
    }
}

async function search(params) {
    if (params === null || typeof params !== 'object' || Array.isArray(params))
        throw {status: 400, message: "Invalid search parameters"};
    if ("term" in params) {
        const page = "page" in params ? params.page : 0;
        try {
            return await doSearch(params.term, page);
        } catch (e) {
            if (typeof e === "object" && "status" in e && "message" in e)
                throw e;
            if (typeof e === "string" && e.startsWith("Too Many Requests"))
                throw { status: 429, message: e };
            console.error(`Error occurred while trying to search for anime ${params.term}: ${e.stack ?? e}`);
            if (e.errInfo) console.error(`Error info: ${JSON.stringify(e.errInfo, null, 2)}`);
            throw { status: 500, message: `Error occurred while trying to search for anime ${params.term}: ${e}` };
        }
    } else {
        throw { status: 400, message: "Incorrect search parameters" };
    }
}

wsServer.on("connection", (socket) => {
    console.log("User connected: ", socket.id);
    socket.on("disconnect", (reason) => {
        console.log(`User ${socket.id} disconnected. Reason: ${reason}`);
    });

    mongoClient.db("cards_lists").collection("anime")
        .findOne({}, {sort: {lastUpdated: -1}})
        .then((data) => {
            if ((Date.now() - data.lastUpdated) / 86400000 > 7) {
                console.log("Running auto update all");
                update({},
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
        get({ filter: {_id: getIdFromURL(data)}, resolveRelations: true }).then(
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
        update(data ? { filter: data } : {},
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
    socket.on("updateHistory", (data, callback) => {
        updateHistory(data ?? {}).then(
            (result) => callback(result),
            (e) => callback(e)
        );
    })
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
    update({},
        (e, updates) => wsServer.emit("updateProgress", `${updates}: ${e}`),
        (updateProgress) => wsServer.emit("updateProgress", updateProgress)
    ).then(
        (result) => wsServer.emit("updateFinished", result),
        (e) => {
            if (e.status !== 503 || e.message !== "Update is already in process")
                wsServer.emit("updateFinished", e);
        }
    );
})