import {useContext, useEffect, useState} from "react";
import {Link, useNavigate, useParams} from "react-router";
import './Popup.css';
import {addAPI, getUrlAPI, searchAPI, TableDataContext} from "./WebsocketContext.js";
import {FALLBACK_COVER_SRC} from "./utils.js";

function AddPopup() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { fullTableData } = useContext(TableDataContext);
    const [search, setSearch] = useState("");
    const [searchPage, setSearchPage] = useState(0);
    const [addUrl, setAddUrl] = useState(id ?? "");
    const [relations, setRelations] = useState({});
    const [recommendations, setRecommendations] = useState({});
    const [searchData, setSearchData] = useState({});
    const [data, setData] = useState({});

    function changeAddUrlToId(id) {
        navigate(`/add/${id}`).then(() => {
            setAddUrl(id);
            document.getElementById("popup").scrollTo({ top: 0, left: 0, behavior: "instant" });
        });
    }

    async function generateRecommendations() {
        let newRecommendations = {};
        for (let datum of Object.values(fullTableData)) {
            if (Object.keys(datum.allRelations).some((id) => id in newRecommendations))
                continue;
            newRecommendations[datum._id] = {
                series: datum.series,
                relations: Object.fromEntries(Object.entries(datum.allRelations).filter(([id,]) => !(id in fullTableData)))
            };
            if (!Object.keys(newRecommendations[datum._id].relations).length)
                delete newRecommendations[datum._id];
        }
        return newRecommendations;
    }

    useEffect(() => {
        const timer = setTimeout(() => {
            document.querySelector("#popup input#url").value = addUrl;
            document.getElementById("animeInfo").reset();
            if (addUrl) {
                getUrlAPI(addUrl).then((result) => {
                    setData(result);
                    if ("status" in result)
                        document.getElementById("status").value = result.status;
                    if ("ownStatus" in result)
                        document.getElementById("ownStatus").value = result.ownStatus;
                    if (result.relations) {
                        let newRelations = { ...relations };
                        for (let id in result.relations) {
                            if (!(id in fullTableData))
                                newRelations[id] = result.relations[id];
                        }
                        setRelations(newRelations);
                    }
                    document.getElementById("status").dispatchEvent(new Event("change", { bubbles: true }))
                    document.getElementById("ownStatus").dispatchEvent(new Event("change", { bubbles: true }))
                });
            } else {
                navigate(`/add`);
                setData({});
            }
        }, addUrl === id && !document.querySelector("#popup input#url").value ? 0 : 500);
        return () => clearTimeout(timer);
    }, [addUrl]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search) {
                if (searchPage === 0)
                    searchAPI(search, searchPage).then((data) => {
                        if (data)
                            setSearchData(data);
                    });
                setSearchPage(0);
            } else {
                setSearchData({});
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        if (search)
            searchAPI(search, searchPage).then((data) => {
                if (data)
                    setSearchData(data);
            });
    }, [searchPage]);

    return (
        <>
            <Link to="/">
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
                <h2>Add Anime</h2>
                <div onFocus={() => document.querySelector("#searchDropdown").style.display = "grid"}
                     onBlur={() => document.querySelector("#searchDropdown").style.display = "none"}>
                    <input className="fill" id={"search"} placeholder={"Search"} onChange={e => setSearch(e.target.value)}/>
                    <div id={"searchDropdown"} tabIndex={-1}>
                        {Object.entries(searchData).map(([title, data]) => (
                            <label key={data.i} onClick={(() => {
                                if (data.i) {
                                    changeAddUrlToId(data.i);
                                    document.querySelector("#searchDropdown").style.display = "none";
                                } else if (data.t.startsWith("<span class=\"dd-more\">")) {
                                    setSearchPage(searchPage+1)
                                }
                            })}>{title}</label>
                        ))}
                    </div>
                </div>
                <input className="fill" id={"url"} placeholder={"Anisearch URL"} onChange={e => setAddUrl(e.target.value)}></input>
                <form id="animeInfo" style={Object.keys(data).length ? {display: "block"} : {display: "none"}} onSubmit={(e) => {
                    e.preventDefault();
                    document.getElementById("timestamp").disabled = false;
                    document.getElementById("filmId").disabled = false;
                    addAPI(addUrl, Object.fromEntries(new FormData(document.getElementById("animeInfo")).entries())).then(() => setAddUrl(""));
                }}>
                    <h3 id="name" style={Array.isArray(data.name) ? {display: "none"} : {}}>{data.name}</h3>
                    <select className="fill" style={Array.isArray(data.name) ? {display: "block"} : {}} name={"name"} id={"name"}>
                        {Array.isArray(data.name) ? data.name.map((name, index) => <option key={index} value={name}>{name}</option>) : <></>}
                    </select>
                    <div className="horizontal">
                        <div className="table">
                            <div className="row">
                                <label>Series: </label>
                                <input className="fill" type={"text"} defaultValue={"series" in data ? data.series : data.name} name={"series"} id={"series"} required/>
                            </div>
                            <div className="row">
                                <label>Series Part: </label>
                                <input className="fill" type={"number"} min={1} defaultValue={"seriesPart" in data ? data.seriesPart : 1} name={"seriesPart"} id={"seriesPart"} required/>
                            </div>
                            <div className="row">
                                <label>Season: </label>
                                <input className="fill" type={"number"} min={0} step={0.25} defaultValue={"season" in data ? data.season : 1} name={"season"} id={"season"} required/>
                            </div>
                            <div className="row">
                                <label>Status: </label>
                                <select className="fill" onChange={(e) =>  {
                                    const timestampInput = document.getElementById("timestamp");
                                    if (e.target.value === "done") {
                                        timestampInput.value = timestampInput.max;
                                        timestampInput.disabled = true;
                                    } else if (e.target.value === "queue") {
                                        timestampInput.value = timestampInput.min;
                                        timestampInput.disabled = true;
                                    } else {
                                        timestampInput.disabled = false;
                                    }
                                }} defaultValue={"queue"} name={"status"} id={"status"} required>
                                    <option value={"ongoing"}>Ongoing</option>
                                    <option value={"queue"}>Queue</option>
                                    <option value={"done"}>Done</option>
                                    <option value={"abandoned"}>Abandoned</option>
                                </select>
                            </div>
                            <div className="row">
                                <label>Timestamp: </label>
                                <input className="fill" type={"number"} min={0} max={data.volume} defaultValue={"timestamp" in data ? data.timestamp : 0} name={"timestamp"} id={"timestamp"} required/>
                            </div>
                            <div className="row">
                                <label>Own Status: </label>
                                <select className="fill" onChange={(e) =>  {
                                    const filmIdInput = document.getElementById("filmId");
                                    if (["ongoing", "owned"].includes(e.target.value)) {
                                        filmIdInput.disabled = false;
                                        if (filmIdInput.value === -1)
                                            filmIdInput.value = 0;
                                    } else {
                                        filmIdInput.value = -1;
                                        filmIdInput.disabled = true;
                                    }
                                }} name={"ownStatus"} id={"ownStatus"} required>
                                    <option value={"unknown"}>Unknown</option>
                                    <option value={"planned"}>Planned</option>
                                    <option value={"ongoing"}>Ongoing</option>
                                    <option value={"owned"}>Owned</option>
                                </select>
                            </div>
                            <div className="row">
                                <label>Film ID: </label>
                                <input className="fill" type={"number"} min={0} defaultValue={"filmId" in data ? data.filmId : undefined} name={"filmId"} id={"filmId"}/>
                            </div>
                        </div>
                        <Link to={"https://www.anisearch.com/anime/" + data._id} target={"_blank"}><img id="cover" src={"cover" in data ? data.cover : undefined} alt={"Cover of the anime to add"}  onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/></Link>
                    </div>
                    <label id={"message"}>{data.fromDB ? "Anime already exists" : ""}</label><br/>
                    <input type="submit" value="Create Anime" disabled={data.fromDB} id={"submit"} />
                </form>
                <ul className={"cover-list"}>
                    {Object.entries(relations).map(([relationId, relation]) => (
                        <li key={relationId} onClick={() => {
                            changeAddUrlToId(relationId);
                            const newRelations = {...relations};
                            delete newRelations[relationId];
                            setRelations(newRelations);
                        }}>
                            <img src={relation.cover} alt={"Cover of an anime related to one that has been added"} onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/>
                            <span>
                                <span>{relation.type}</span>
                                {relation.name}
                            </span>
                        </li>
                    ))}
                </ul>
                {Object.entries(recommendations).map(([, info]) => (
                    <>
                        <h4>{info.series}</h4>
                        <ul className={"cover-list"}>
                            {Object.entries(info.relations).map(([relationId, relation]) => (
                                <li key={relationId} onClick={() => changeAddUrlToId(relationId)}>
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