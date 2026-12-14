import {Link} from "react-router";
import {useContext, useEffect, useState} from "react";
import {FALLBACK_COVER_SRC, getPublishStatusClass, getLanguageImage, getLanguageName} from "./utils.js";
import {getAuditLog, TableDataContext} from "./WebsocketContext.js";

const PROPERTY_TYPES = Object.freeze({
    "name": null,
    "aliases": null,
    "timePerUnit": null,
    "totalTime": null,
    "started": null,
    "finished": null,
    "genres": null,
    "tags": null,
    "studio": null,
    "staff": null,
    "volumeEstimated": null,
    "volume": null,
    "units": null,
    "publishStatus": null,
    "broadcast": null,
    "languages": "languages",
    "subLanguages": "languages",
    "dubLanguages": "languages",
    "streams": "streams",
    "cover": null,
    "relations": "relations",
    "allRelations": "relations",
    "series": null,
    "seriesPart": null,
    "season": null,
    "status": null,
    "timestamp": null,
    "ownStatus": null,
    "filmId": null,
    "pinned": null,
});

function camelCaseToWords(str) {
    const words = str.replace(/([a-z\d])([A-Z])/g, "$1 $2").trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

function AuditLogPopup() {
    const { fullTableData } = useContext(TableDataContext);
    const [fullAuditLog, setFullAuditLog] = useState([]);
    const [reason, setReason] = useState("all");
    const [filter, setFilter] = useState(new Set());
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(5);
    const auditLog = fullAuditLog
        .filter((audit) => reason === "all" || audit.reason === reason)
        .filter((audit) => !filter.size || [...filter].some(prop => prop in audit.difference))
        .map((audit) => {
            if (filter.size)
                audit = {
                    ...audit,
                    difference: Object.fromEntries(
                        Object.entries(audit.difference).filter(([key,]) => filter.has(key))
                    )
                };
            return audit;
        })
        .slice((page - 1) * pageSize, page * pageSize);

    function createDifferenceView(entryId, difference, i = 0) {
        return Object.entries(difference).map(([key, difference]) => {
            const title = i === 0 ? (<h3>{key.charAt(0).toUpperCase() + key.slice(1)}</h3>) :
                i === 1 ? (<h4>{key}</h4>) :
                    i === 2 ?(<p><strong>{key}</strong></p>)
                        : (<h5>{key}</h5>);
            if (i !== 0 || PROPERTY_TYPES[key] === null) {
                if (!Array.isArray(difference))
                    return (<>{title}{createDifferenceView(entryId, difference, i + 1)}</>);
                if (Array.isArray(difference[0]) && Array.isArray(difference[1]))
                    return (<>
                        {title}
                        {difference[0].length ? (<p>Removed {difference[0].map(JSON.stringify).join(", ")}</p>) : <></>}
                        {difference[1].length ? (<p>Added {difference[1].map(JSON.stringify).join(", ")}</p>) : <></>}
                    </>);
                if (difference[0] === null)
                    return (<>{title}<p>Set to {JSON.stringify(difference[1])}</p></>);
                if (difference[1] === null)
                    return (<>{title}<p>Unset from {JSON.stringify(difference[0])}</p></>);
                return (<>{title}<p>{JSON.stringify(difference[0])} ➔ {JSON.stringify(difference[1])}</p></>);
            }
            if (PROPERTY_TYPES[key] === "languages") {
                const added = [];
                const changed = [];
                const removed = [];
                for (let entry of Object.entries(difference)) {
                    if (Array.isArray(entry[1])) {
                        if (entry[1][0] === null)
                            added.push(entry);
                        else if (entry[1][1] === null)
                            removed.push(entry);
                        else
                            changed.push(entry);
                    } else {
                        changed.push(entry);
                    }
                }
                return (<>
                    {title}
                    {added.length ?
                        <>
                            <h4>Added</h4>
                            <div>
                                {added.map(([langCode, langDiff], index) => <img
                                    className={`flag ${getPublishStatusClass(langDiff[1].status)}`} key={index}
                                    src={getLanguageImage(langCode)}
                                    alt={`Language ${getLanguageName(langCode)} Image`}/>)}
                            </div>
                        </> : <></>
                    }
                    {removed.length ?
                        <>
                            <h4>Removed</h4>
                            <div>
                                {removed.map(([langCode, langDiff], index) => <img
                                    className={`flag ${getPublishStatusClass(langDiff[0].status)}`} key={index}
                                    src={getLanguageImage(langCode)}
                                    alt={`Language ${getLanguageName(langCode)} Image`}/>)}
                            </div>
                        </> : <></>
                    }
                    {changed.length ?
                        <>
                            <h4>Changed</h4>
                            {changed.map(([langCode, langDiff]) => {
                                const title = <p><strong>{getLanguageName(langCode)}</strong></p>
                                if (Array.isArray(langDiff))
                                    return <>{title}<p>{JSON.stringify(langDiff[0])} ➔ {JSON.stringify(langDiff[1])}</p></>
                                return <>{title}{createDifferenceView(entryId, langDiff, 3)}</>
                            })}
                        </> : <></>
                    }
                </>);
            }
            if (PROPERTY_TYPES[key] === "relations") {
                const added = [];
                const changed = [];
                const removed = [];
                for (let entry of Object.entries(difference)) {
                    if (Array.isArray(entry[1])) {
                        if (entry[1][0] === null)
                            added.push(entry);
                        else if (entry[1][1] === null)
                            removed.push(entry);
                        else
                            changed.push(entry);
                    } else {
                        changed.push(entry);
                    }
                }
                return (<>
                    {title}
                    {added.length ?
                        <>
                            <h4>Added</h4>
                            <ul className={"cover-list"}>
                                {added.map(([relId, relDiff]) =>
                                    <li key={relId}>
                                        <img src={relDiff[1].cover} alt={"Cover of an anime that has been added"} onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/>
                                        <span>
                                            {relDiff[1].type ? <span>{relDiff[1].type}</span> : <></>}
                                            {relDiff[1].name}
                                        </span>
                                    </li>)}
                            </ul>
                        </> : <></>
                    }
                    {removed.length ?
                        <>
                            <h4>Removed</h4>
                            <ul className={"cover-list"}>
                                {removed.map(([relId, relDiff]) =>
                                    <li key={relId}>
                                        <img src={relDiff[0].cover} alt={"Cover of an anime that has been added"} onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/>
                                        <span>
                                            {relDiff[0].type ? <span>{relDiff[0].type}</span> : <></>}
                                            {relDiff[0].name}
                                        </span>
                                    </li>)}
                            </ul>
                        </> : <></>
                    }
                    {changed.length ?
                        <>
                            <h4>Changed</h4>
                            {changed.map(([relId, relDiff]) => {
                                const title = <p><strong>{
                                    relId in fullTableData ? fullTableData[relId].name :
                                        entryId in fullTableData ? fullTableData[entryId].allRelations[relId].name :
                                            entryId
                                }</strong></p>
                                if (Array.isArray(relDiff))
                                    return <>{title}<p>{JSON.stringify(relDiff[0])} ➔ {JSON.stringify(relDiff[1])}</p></>
                                return <>{title}{createDifferenceView(entryId, relDiff, 3)}</>
                            })}
                        </> : <></>
                    }
                </>);
            }
            if (PROPERTY_TYPES[key] === "streams") {
                const added = [];
                const changed = [];
                const removed = [];
                for (let entry of Object.entries(difference)) {
                    if (Array.isArray(entry[1])) {
                        if (entry[1][0] === null)
                            added.push(entry);
                        else if (entry[1][1] === null)
                            removed.push(entry);
                        else
                            changed.push(entry);
                    } else {
                        changed.push(entry);
                    }
                }
                return (<>
                    {title}
                    {added.length ?
                        <>
                            <h4>Added</h4>
                            <div>
                                {added.map(([link, streamDiff], index) =>
                                    <Link to={link} target={"_blank"}>
                                        <img className={"stream"} key={index} src={streamDiff[1].cover} alt={`Streaming Platform Cover Image`} />
                                    </Link>)}
                            </div>
                        </> : <></>
                    }
                    {removed.length ?
                        <>
                            <h4>Removed</h4>
                            <div>
                                {removed.map(([link, streamDiff], index) =>
                                    <Link to={link} target={"_blank"}>
                                        <img className={"stream"} key={index} src={streamDiff[0].cover} alt={`Streaming Platform Cover Image`} />
                                    </Link>)}
                            </div>
                        </> : <></>
                    }
                    {changed.length ?
                        <>
                            <h4>Changed</h4>
                            {changed.map(([link, streamDiff]) => {
                                const title = <p><strong>{link}</strong></p>
                                if (Array.isArray(streamDiff))
                                    return <>{title}<p>{JSON.stringify(streamDiff[0])} ➔ {JSON.stringify(streamDiff[1])}</p></>
                                return <>{title}{createDifferenceView(entryId, streamDiff, 3)}</>
                            })}
                        </> : <></>
                    }
                </>);
            }
        })
    }

    useEffect(() => {
        getAuditLog({}).then(setFullAuditLog);
        function handleClickOutside(event) {
            let element = document.querySelector("#popup .dropdown>.dropdown-content[style*='display: grid']");
            if (element && !element.parentElement.contains(event.target)) {
                const popup = document.getElementById("popup");
                element.style.display = "none";
                popup.style.minHeight = "auto";
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        }
    }, []);

    function handleClickDropdown(event) {
        const element = event.target.parentElement.querySelector(".dropdown-content");
        const elementTop = element.parentElement.getBoundingClientRect().bottom;
        const popup = document.getElementById("popup");
        const popupTop = popup.getBoundingClientRect().top;
        const hide = element.style.display === "grid";
        element.style.display = hide ? "none" : "grid";
        popup.style.minHeight = hide ? "auto" : `${element.scrollHeight + elementTop - popupTop + 2}px`;
    }

    return (
        <>
            <Link to="/">
                <div id="overlay"></div>
            </Link>
            <div id="popup">
                <h2 id="name">Audit Log</h2>
                <div className={"horizontal"}>
                    <div className={"dropdown"} id={"audit-filter-dropdown"}>
                        <button onClick={handleClickDropdown}>Filter</button>
                        <div className={"dropdown-content"} tabIndex={-1} onChange={() => {
                            let filters = new Set();
                            document.querySelectorAll("#audit-filter-dropdown .dropdown-content input").forEach(input => {
                                if (input.checked)
                                    filters.add(input.name);
                            });
                            setFilter(filters);
                        }}>
                            {Object.keys(PROPERTY_TYPES).map((property, index) => (
                                <label key={index}><input type={"checkbox"} name={property} />{camelCaseToWords(property)}</label>
                            ))}
                        </div>
                    </div>
                    <label>Reason: </label>
                    <select onChange={(e) => setReason(e.target.value)} id={"reason"} required>
                        <option value={"all"}>All</option>
                        <option value={"add"}>Add</option>
                        <option value={"edit"}>Edit</option>
                        <option value={"update"}>Update</option>
                    </select>
                </div>
                <div className={"horizontal"}>
                    <label>Page: </label>
                    <input type={"number"} min={1} defaultValue={1} id={"page"} onChange={(e) => setPage(Number(e.target.value))}/>
                    <label>Entries per Page: </label>
                    <input type={"number"} min={1} defaultValue={5} id={"pageSize"} onChange={(e) => setPageSize(Number(e.target.value))}/>
                </div>
                {auditLog.map((audit) => (
                    <>
                        <h2>{fullTableData[audit.entryId]?.name ?? audit.entryId}: {new Date(audit.time).toLocaleString()}{audit.reason === "add" ? " (Added)" : ""}</h2>
                        {audit.reason !== "add" ? createDifferenceView(audit.entryId, audit.difference) : <></>}
                    </>
                ))}
            </div>
        </>
    );
}

export default AuditLogPopup