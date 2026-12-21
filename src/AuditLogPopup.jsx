import {Link, useParams} from "react-router";
import {useContext, useEffect, useState} from "react";
import {
    getPublishStatusClass,
    getLanguageImage,
    getLanguageName,
    capitalizeFirstLetter, camelCaseToWords
} from "../common/utils.js";
import {getAuditLog, TableDataContext} from "./utils/WebsocketContext.js";
import {FALLBACK_COVER_SRC} from "../common/constants.js";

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

function AuditLogPopup() {
    const { type, id } = useParams();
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

    const isInDB = (type, id) => type in fullTableData && id in fullTableData[type];

    function createDifferenceView(entryId, difference, i = 0) {
        return Object.entries(difference).map(([key, difference]) => {
            const title = <p className={`header-${i}`}>{i === 0 ? capitalizeFirstLetter(key) : key}</p>;
            if (i !== 0 || PROPERTY_TYPES[key] === null) {
                if (!Array.isArray(difference))
                    return (<div key={key}>{title}{createDifferenceView(entryId, difference, i + 1)}</div>);
                if (Array.isArray(difference[0]) && Array.isArray(difference[1]))
                    return (<div key={key}>
                        {title}
                        {difference[0].length ? (<p>Removed {difference[0].map(JSON.stringify).join(", ")}</p>) : <></>}
                        {difference[1].length ? (<p>Added {difference[1].map(JSON.stringify).join(", ")}</p>) : <></>}
                    </div>);
                if (difference[0] === null)
                    return (<div key={key}>{title}<p>Set to {JSON.stringify(difference[1])}</p></div>);
                if (difference[1] === null)
                    return (<div key={key}>{title}<p>Unset from {JSON.stringify(difference[0])}</p></div>);
                return (<div key={key}>{title}<p>{JSON.stringify(difference[0])} ➔ {JSON.stringify(difference[1])}</p></div>);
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
                return (<div key={key}>
                    {title}
                    {added.length ?
                        <>
                            <p className="header-1">Added</p>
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
                            <p className="header-1">Removed</p>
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
                            <p className="header-1">Changed</p>
                            {changed.map(([langCode, langDiff]) => {
                                const title = <p className="header-2">{getLanguageName(langCode)}</p>
                                if (Array.isArray(langDiff))
                                    return <div key={langCode}>
                                        {title}
                                        <p>{JSON.stringify(langDiff[0])} ➔ {JSON.stringify(langDiff[1])}</p>
                                    </div>
                                return <div key={langCode}>
                                    {title}
                                    {createDifferenceView(entryId, langDiff, 3)}
                                </div>
                            })}
                        </> : <></>
                    }
                </div>);
            }
            if (PROPERTY_TYPES[key] === "relations") {
                const added = {};
                const changed = {};
                const removed = {};
                for (const [type, typeDiff] of Object.entries(difference)) {
                    added[type] = [];
                    changed[type] = [];
                    removed[type] = [];
                    if (Array.isArray(typeDiff)) {
                        if (typeDiff[1] === null)
                            removed[type].push(...Object.entries(typeDiff[0]).map(([relId, relation]) => [relId, [relation, null]]));
                        else
                            added[type].push(...Object.entries(typeDiff[1]).map(([relId, relation]) => [relId, [null, relation]]));
                    } else {
                        for (const entry of Object.entries(typeDiff)) {
                            if (Array.isArray(entry[1])) {
                                if (entry[1][0] === null)
                                    added[type].push(entry);
                                else if (entry[1][1] === null)
                                    removed[type].push(entry);
                                else
                                    changed[type].push(entry);
                            } else {
                                changed[type].push(entry);
                            }
                        }
                    }
                }
                return (<div key={key}>
                    {title}
                    {[...new Set([...Object.keys(added), ...Object.keys(changed), ...Object.keys(removed)])].map(type =>
                        <div key={type}>
                            <p className="header-1">{capitalizeFirstLetter(type)}</p>
                            {type in added && added[type].length ?
                                <>
                                    <p className="header-2">Added</p>
                                    <ul className={"cover-list"}>
                                        {added[type].map(([relId, relDiff]) =>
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
                            {type in removed && removed[type].length ?
                                <>
                                    <p className="header-2">Removed</p>
                                    <ul className={"cover-list"}>
                                        {removed[type].map(([relId, relDiff]) =>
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
                            {type in changed && changed[type].length ?
                                <>
                                    <p className="header-2">Changed</p>
                                    {changed[type].map(([relId, relDiff]) => {
                                        const title = <p className="header-3">{
                                            relId in fullTableData ? fullTableData[relId].name :
                                                entryId in fullTableData ? fullTableData[entryId].allRelations[relId].name :
                                                    entryId
                                        }</p>
                                        if (Array.isArray(relDiff))
                                            return <div key={relId}>
                                                {title}
                                                <p>{JSON.stringify(relDiff[0])} ➔ {JSON.stringify(relDiff[1])}</p>
                                        </div>
                                        return <div key={relId}>
                                            {title}
                                            {createDifferenceView(entryId, relDiff, 4)}
                                        </div>
                                    })}
                                </> : <></>
                            }
                        </div>
                    )}
                </div>);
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
                return (<div key={key}>
                    {title}
                    {added.length ?
                        <>
                            <p className="header-1">Added</p>
                            <div>
                                {added.map(([link, streamDiff], index) =>
                                    <Link to={link} target={"_blank"} key={index}>
                                        <img className={"stream"} src={streamDiff[1].cover} alt={`Streaming Platform Cover Image`} />
                                    </Link>)}
                            </div>
                        </> : <></>
                    }
                    {removed.length ?
                        <>
                            <p className="header-1">Removed</p>
                            <div>
                                {removed.map(([link, streamDiff], index) =>
                                    <Link to={link} target={"_blank"} key={index}>
                                        <img className={"stream"} src={streamDiff[0].cover} alt={`Streaming Platform Cover Image`} />
                                    </Link>)}
                            </div>
                        </> : <></>
                    }
                    {changed.length ?
                        <>
                            <p className="header-1">Changed</p>
                            {changed.map(([link, streamDiff]) => {
                                const title = <p className="header-2">{link}</p>
                                if (Array.isArray(streamDiff))
                                    return <div key={link}>
                                        {title}
                                        <p>{JSON.stringify(streamDiff[0])} ➔ {JSON.stringify(streamDiff[1])}</p>
                                </div>
                                return <div key={link}>
                                    {title}
                                    {createDifferenceView(entryId, streamDiff, 3)}
                                </div>
                            })}
                        </> : <></>
                    }
                </div>);
            }
        })
    }

    useEffect(() => {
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

    useEffect(() => {
        getAuditLog({
            type: type,
            filter: id ? { entryId: id } : {}
        }).then(setFullAuditLog);
    }, [type, id]);

    function handleClickDropdown(event) {
        const element = event.target.parentElement.querySelector(".dropdown-content");
        const elementTop = element.parentElement.getBoundingClientRect().bottom;
        const popup = document.getElementById("popup");
        const popupTop = popup.getBoundingClientRect().top;
        const hide = element.style.display === "grid";
        element.style.display = hide ? "none" : "grid";
        popup.style.minHeight = hide ? "auto" : `min(95%,${element.scrollHeight + elementTop - popupTop + 2}px)`;
    }

    function handleDropdownChange() {
        let filters = new Set();
        document.querySelectorAll("#audit-filter-dropdown .dropdown-content input").forEach(input => {
            if (input.checked)
                filters.add(input.name);
        });
        setFilter(filters);
    }

    return (
        <>
            <Link to={`/${type}`}>
                <div id="overlay"></div>
            </Link>
            <div id="popup">
                <h2 id="name">Audit Log</h2>
                <div className={"horizontal"}>
                    <div className={"dropdown"} id={"audit-filter-dropdown"}>
                        <button onClick={handleClickDropdown}>Filter</button>
                        <div className={"dropdown-content"} tabIndex={-1} onChange={handleDropdownChange}>
                            <button onClick={() => {
                                const inputs = document.querySelectorAll("#audit-filter-dropdown .dropdown-content input");
                                const value = !inputs[0].checked;
                                inputs.forEach(input => input.checked = value);
                                handleDropdownChange();
                            }}>All</button>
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
                {auditLog.map((audit, index) => (
                    <div key={index}>
                        <h2>
                            <Link to={`/${type}/show/${audit.entryId}`}>
                                {isInDB(type, audit.entryId) ? fullTableData[type][audit.entryId].name : audit.entryId}
                            </Link>: {new Date(audit.time).toLocaleString()}{audit.reason === "add" ? " (Added)" : ""}
                        </h2>
                        {audit.reason !== "add" ? createDifferenceView(audit.entryId, audit.difference) : <></>}
                    </div>
                ))}
            </div>
        </>
    );
}

export default AuditLogPopup