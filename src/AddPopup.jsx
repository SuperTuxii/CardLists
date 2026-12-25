import {useContext, useEffect, useState} from "react";
import {Link, useNavigate, useParams} from "react-router";
import './style/Popup.css';
import {addAPI, getUrlAPI, searchAPI, TableDataContext} from "./utils/WebsocketContext.js";
import {
    capitalizeFirstLetter,
    getLanguageImage,
    getLanguageName,
    getPublishStatusClass, getTypeIdFromAnisearchURL
} from "../common/utils.js";
import {FALLBACK_COVER_SRC, mediaTypes, ownStatusValues, statusValues} from "../common/constants.js";
import {errorToast} from "./utils/ToastUtils.js";

function AddPopup() {
    const { type, id } = useParams();
    const navigate = useNavigate();
    const { fullTableData } = useContext(TableDataContext);
    const [search, setSearch] = useState("");
    const [searchPage, setSearchPage] = useState(0);
    const [selectType, setSelectType] = useState(type);
    const [addUrl, setAddUrl] = useState(id ?? "");
    const [recommendations, setRecommendations] = useState({});
    const [searchData, setSearchData] = useState([]);
    const [data, setData] = useState({});

    const [status, setStatus] = useState("queue");
    const [timestamp, setTimestamp] = useState(0);
    const [ownStatus, setOwnStatus] = useState("unknown");
    const [filmId, setFilmId] = useState(-1);

    const isInDB = (type, id) => type in fullTableData && id in fullTableData[type];

    function changeAddUrlToIdType(id, type) {
        setSelectType(type);
        setAddUrl(id);
        document.getElementById("popup").scrollTo({ top: 0, left: 0, behavior: "instant" });
    }

    async function generateRecommendations() {
        let newRecommendations = {};
        for (let datum of Object.values(fullTableData[selectType])) {
            if (!(selectType in datum.allRelations) || Object.keys(datum.allRelations[selectType]).some((id) => id in newRecommendations))
                continue;
            newRecommendations[datum._id] = {
                series: datum.series,
                relations: Object.fromEntries(Object.entries(datum.allRelations[selectType]).filter(([id,]) => !(id in fullTableData[selectType])))
            };
            if (!Object.keys(newRecommendations[datum._id].relations).length)
                delete newRecommendations[datum._id];
        }
        return newRecommendations;
    }

    function handleTypeChange(type) {
        setSelectType(type);
        setAddUrl("");
    }

    function handleStatusChange(status, data) {
        setStatus(status);
        if (status === "queue") {
            setTimestamp(0);
        } else if (status === "done") {
            setTimestamp(data.volume ?? 0);
        }
    }

    function handleOwnStatusChange(status, data) {
        setOwnStatus(status);
        if (["unknown", "planned"].includes(status)) {
            setFilmId(-1);
        } else {
            setFilmId(data.filmId ?? 0);
        }
    }

    useEffect(() => {
        let timer = undefined;
        if (addUrl) {
            try {
                const [newType, newId] = getTypeIdFromAnisearchURL(/^\d+$/.test(addUrl) ? `${selectType}/${addUrl}` : addUrl);
                setSelectType(newType);
                timer = setTimeout(() => navigate(`/${newType}/add/${newId}`), 500);
                return () => clearTimeout(timer);
            } catch (e) {
                timer = setTimeout(() => errorToast(e), 500);
            }
        }
        if (mediaTypes.includes(selectType))
            navigate(`/${selectType}/add`).then(() => setData({}));
        else
            navigate(`/${mediaTypes[0]}/add`).then(() => {
                setSelectType(mediaTypes[0]);
                setData({});
            });
        return timer ? () => clearTimeout(timer) : undefined;
    }, [selectType, addUrl]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search) {
                if (searchPage === 0)
                    searchAPI(search, selectType, searchPage).then((data) => {
                        if (data)
                            setSearchData(data);
                    });
                setSearchPage(0);
            } else {
                setSearchData([]);
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        if (search)
            searchAPI(search, selectType, searchPage).then((data) => {
                if (data)
                    setSearchData(data);
            });
    }, [searchPage]);

    useEffect(() => {
        if (id) {
            getUrlAPI(`${type}/${id}`).then((result) => {
                setData(result);
                if ("status" in result)
                    handleStatusChange(result.status, result);
                if ("ownStatus" in result)
                    handleOwnStatusChange(result.ownStatus, result);
            });
        }
    }, [type, id]);

    return (
        <>
            <Link to={`/${type}`}>
                <div id="overlay"></div>
            </Link>
            <div id="popup">
                <div className={"top-right-items"}>
                    <button onClick={() => {
                        if (Object.keys(recommendations).length)
                            setRecommendations({});
                        else
                            generateRecommendations().then(setRecommendations);
                    }}>Recommendations</button>
                </div>
                <h2>Add Media</h2>
                <select value={selectType} onChange={(e) => handleTypeChange(e.target.value)} className="fill" id={"type"} required>
                    {mediaTypes.map((mediaType, index) => (
                        <option value={mediaType} key={index}>{capitalizeFirstLetter(mediaType)}</option>
                    ))}
                </select>
                <div onFocus={() => document.querySelector("#searchDropdown").style.display = "grid"}
                     onBlur={() => document.querySelector("#searchDropdown").style.display = "none"}>
                    <input className="fill" id={"search"} placeholder={"Search"} onChange={e => setSearch(e.target.value)}/>
                    <div id={"searchDropdown"} tabIndex={-1}>
                        {searchData.map(data => (
                            <label key={data.i} onClick={(() => {
                                if (data.i) {
                                    changeAddUrlToIdType(data.i, selectType);
                                    document.querySelector("#searchDropdown").style.display = "none";
                                } else if (data.t.startsWith("<span class=\"dd-more\">")) {
                                    setSearchPage(searchPage+1)
                                }
                            })}>{data.title}</label>
                        ))}
                    </div>
                </div>
                <input className="fill" id={"url"} placeholder={"Anisearch URL"} value={addUrl} onChange={e => setAddUrl(e.target.value)}></input>
                <form id="animeInfo" style={Object.keys(data).length ? {display: "block"} : {display: "none"}} onSubmit={(e) => {
                    e.preventDefault();
                    document.getElementById("timestamp").disabled = false;
                    document.getElementById("filmId").disabled = false;
                    addAPI(
                        /^\d+$/.test(addUrl) ? `${selectType}/${addUrl}` : addUrl,
                        Object.fromEntries(new FormData(document.getElementById("animeInfo")).entries())).then(() => setAddUrl("")
                    );
                }}>
                    <h3 id="name" style={Array.isArray(data.name) ? {display: "none"} : {}}>{data.name}</h3>
                    <select name={"name"} id={"name"} className="fill"
                            style={Array.isArray(data.name) ? {display: "block"} : {}}
                            onChange={(e) => {
                                if (!Array.isArray(data.name))
                                    return;
                                const seriesElement = document.getElementById("series");
                                if (!data.series && data.name.includes(seriesElement.value))
                                    seriesElement.value = e.target.value;
                            }}>
                        {Array.isArray(data.name) ? data.name.map((name, index) => <option key={index} value={name}>{name}</option>) : <></>}
                    </select>
                    <div className="horizontal">
                        <div className="table">
                            <div className="row">
                                <label>Series: </label>
                                <input
                                    className="fill" name={"series"} id={"series"}
                                    type={"text"}
                                    defaultValue={data.series ?? (Array.isArray(data.name) ? data.name[0] : data.name)}
                                    required
                                />
                            </div>
                            <div className="row">
                                <label>Series Part: </label>
                                <input
                                    className="fill" name={"seriesPart"} id={"seriesPart"}
                                    type={"number"}
                                    min={1} defaultValue={data.seriesPart ?? 1}
                                    required
                                />
                            </div>
                            <div className="row">
                                <label>Season: </label>
                                <input
                                    className="fill" name={"season"} id={"season"}
                                    type={"number"}
                                    min={0} step={0.25} defaultValue={data.season ?? 1}
                                    required
                                />
                            </div>
                            <div className="row">
                                <label>Status: </label>
                                <select
                                    className="fill" name={"status"} id={"status"}
                                    value={status}
                                    onChange={(e) => handleStatusChange(e.target.value, data)}
                                    required
                                >
                                    {statusValues.map(value => <option key={value} value={value}>{capitalizeFirstLetter(value)}</option>)}
                                </select>
                            </div>
                            <div className="row">
                                <label>Timestamp: </label>
                                <input
                                    name={"timestamp"} id={"timestamp"}
                                    className="fill"
                                    type={"number"}
                                    min={0} max={!data.volumeEstimated ? data.volume : ""} value={timestamp}
                                    onChange={(e) => setTimestamp(Number(e.target.value))}
                                    disabled={status === "queue" || (status === "done" && !data.volumeEstimated)}
                                    required
                                />
                            </div>
                            <div className="row">
                                <label>Own Status: </label>
                                <select
                                    className="fill" name={"ownStatus"} id={"ownStatus"}
                                    value={ownStatus}
                                    onChange={(e) => handleOwnStatusChange(e.target.value, data)}
                                    required
                                >
                                    {ownStatusValues.map(value => <option key={value} value={value}>{capitalizeFirstLetter(value)}</option>)}
                                </select>
                            </div>
                            <div className="row">
                                <label>Film ID: </label>
                                <input
                                    name={"filmId"} id={"filmId"}
                                    className="fill"
                                    type={"number"}
                                    min={0} value={filmId}
                                    onChange={(e) => setFilmId(Number(e.target.value))}
                                    disabled={["unknown", "planned"].includes(ownStatus)}
                                />
                            </div>
                        </div>
                        <Link to={data.url} target={"_blank"}>
                            <img
                                id="cover" src={data.cover ?? undefined} alt={"Cover of the anime to add"}
                                onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}
                            />
                        </Link>
                    </div>
                    <div className="table">
                        {data.aliases ?
                            <div className="row">
                                <label>Aliases</label>
                                <ul>{data.aliases.map((item, index) => <li key={index}>{item}</li>)}</ul>
                            </div>
                            : <></>
                        }
                        {type === "anime" ?
                            <div className="row">
                                <label>Time</label>
                                <label>{data.timePerUnit} | {data.totalTime}</label>
                            </div>
                            : <></>
                        }
                        <div className="row">
                            <label>Volumes</label>
                            {
                                data.volumes && data.chapters ?
                                    <label>{data.volumes} / {data.chapters} {data.units}</label> :
                                    <label>{data.volume}{data.volumeEstimated ? "?" : ""} {data.units}</label>
                            }

                        </div>
                        {data.publishStatus ?
                            <div className="row">
                                <label>Publish Status</label>
                                <label>{data.publishStatus ? capitalizeFirstLetter(data.publishStatus) : ""}</label>
                            </div>
                            : <></>
                        }
                        <div className="row">
                            <label>Published</label>
                            <label>{data.started} - {data.finished}</label>
                        </div>
                        {data.genres && data.genres[0] !== "?" ?
                            <div className="row">
                                <label>Genres</label>
                                <label>{data.genres.join(", ")}</label>
                            </div>
                            : <></>
                        }
                        {data.tags && data.tags[0] !== "?" ?
                            <div className="row">
                                <label>Tags</label>
                                <label>{data.tags.join(", ")}</label>
                            </div>
                            : <></>
                        }
                        {data.studio && data.studio[0] !== "?" ?
                            <div className="row">
                                <label>Studio</label>
                                <ul>
                                    {
                                        data.studio.map((item, index) => <li key={index}>{item}</li>)
                                    }
                                </ul>
                            </div>
                            : <></>
                        }
                        {data.staff && data.staff[0] !== "?" ?
                            <div className="row">
                                <label>Staff</label>
                                <ul>
                                    {
                                        data.staff.map((item, index) => <li key={index}>{item}</li>)
                                    }
                                </ul>
                            </div>
                            : <></>
                        }
                        {data.broadcast ?
                            <div className="row">
                                <label>Broadcast</label>
                                <label>{data.broadcast}</label>
                            </div>
                            :<></>
                        }
                        {data.languages && Object.keys(data.languages).length ?
                            <div className="row">
                                <label>Languages</label>
                                <div>
                                    {Object.entries(data.languages).map(([langCode, lang], index) => (
                                        <img className={`flag ${getPublishStatusClass(lang.status)}`} key={index} src={getLanguageImage(langCode)} alt={`Language ${getLanguageName(langCode)} Image`} />
                                    ))}
                                </div>
                            </div>
                            :<></>
                        }
                        {data.dubLanguages && Object.keys(data.dubLanguages).length ?
                            <div className="row">
                                <label>Dub Languages</label>
                                <div>
                                    {Object.entries(data.dubLanguages).map(([langCode, lang], index) => (
                                        <img className={`flag ${getPublishStatusClass(lang.status)}`} key={index} src={getLanguageImage(langCode)} alt={`Language ${getLanguageName(langCode)} Image`} />
                                    ))}
                                </div>
                            </div>
                            :<></>
                        }
                        {data.subLanguages && Object.keys(data.subLanguages).length ?
                            <div className="row">
                                <label>Sub Languages</label>
                                <div>
                                    {Object.entries(data.subLanguages).map(([langCode, lang], index) => (
                                        <img className={`flag ${getPublishStatusClass(lang.status)}`} key={index} src={getLanguageImage(langCode)} alt={`Language ${getLanguageName(langCode)} Image`} />
                                    ))}
                                </div>
                            </div>
                            :<></>
                        }
                        {data.streams && Object.keys(data.streams).length ?
                            <div className="row">
                                <label>Streams</label>
                                <div>
                                    {
                                        Object.entries(data.streams).map(([link, stream], index) => <Link key={index} to={link} target={"_blank"}><img className={"stream"} src={stream.cover} alt={`Streaming Platform Cover Image`} /></Link>)
                                    }
                                </div>
                            </div>
                            :<></>
                        }
                    </div>
                    {data.relations && Object.keys(data.relations).length ?
                        <div>
                            <h3>Relations</h3>
                            {Object.entries(data.relations).map(([type, relations]) => (
                                <div key={type}>
                                    <h4>{capitalizeFirstLetter(type)}</h4>
                                    <ul className={"cover-list"}>
                                        {Object.entries(relations).map(([id, relation]) => (
                                            <li key={id} onClick={() => {
                                                if (isInDB(type, id))
                                                    navigate(`/${type}/show/${id}`);
                                                else
                                                    changeAddUrlToIdType(id, type);
                                            }}>
                                                <img src={(isInDB(type, id) ? fullTableData[type][id] : relation).cover} alt={"Cover of an anime related to one that has been added"} onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/>
                                                <span>
                                                    {(isInDB(type, id) ? fullTableData[type][id] : relation).name}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div> : <></>
                    }
                    {data.allRelations && Object.keys(data.allRelations).length && Object.entries(data.allRelations)
                        .some(([type, relations]) => !(type in data.relations) || Object.keys(relations).some(id => !(id in data.relations[type]))) ?
                        <div>
                            <h3>All Relations</h3>
                            {Object.entries(data.allRelations).map(([type, relations]) => (
                                <div key={type}>
                                    <h4>{capitalizeFirstLetter(type)}</h4>
                                    <ul className={"cover-list"}>
                                        {Object.entries(relations).map(([id, relation]) => (
                                            <li key={id} onClick={() => {
                                                if (isInDB(type, id))
                                                    navigate(`/${type}/show/${id}`);
                                                else
                                                    changeAddUrlToIdType(id, type);
                                            }}>
                                                <img src={(isInDB(type, id) ? fullTableData[type][id] : relation).cover} alt={"Cover of an anime related to one that has been added"} onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/>
                                                <span>
                                                    {(isInDB(type, id) ? fullTableData[type][id] : relation).name}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div> : <></>
                    }
                    <label id={"message"}>{data.fromDB ? "Media already exists" : ""}</label><br/>
                    <input type="submit" value="Create Media" disabled={data.fromDB} id={"submit"} />
                </form>
                {Object.entries(recommendations).map(([, info]) => (
                    <>
                        <h4>{info.series}</h4>
                        <ul className={"cover-list"}>
                            {Object.entries(info.relations).map(([relationId, relation]) => (
                                <li key={relationId} onClick={() => changeAddUrlToIdType(relationId, selectType)}>
                                    <img src={relation.cover} alt={"Cover of an anime that is recommended"} onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/>
                                    <span>{relation.name}</span>
                                </li>
                            ))}
                        </ul>
                    </>
                ))}
            </div>
        </>
    )
}

export default AddPopup