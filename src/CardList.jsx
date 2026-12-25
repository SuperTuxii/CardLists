import {useContext, useEffect, useState} from "react";
import {Link, Outlet, useLocation, useNavigate, useOutletContext, useParams} from "react-router";
import './style/CardList.css';
import {TableDataContext, updateAll, updateListed} from "./utils/WebsocketContext.js";
import {
    capitalizeFirstLetter,
    getLanguageImage,
    getLanguageName,
    getOwnedFilmUrl,
    getPublishStatusClass
} from "../common/utils.js";
import {
    FALLBACK_COVER_SRC,
    mediaTypes,
    ownStatusValues,
    publishStatusValues,
    statusValues
} from "../common/constants.js";

const propertySpecifierRegex = /(?:^| )(id|name|alias|series|seriesPart|season|status|timestamp|ownStatus|filmId|timePerUnit|totalTime|started|finished|genre|tag|studio|staff|volumeEstimated|volume|units|publishStatus|broadcast|language|dubLanguage|subLanguage|stream|relation|allRelation|pinned)=("[^"]*"|[^" ]*)(?:$|(?: (?!(id|name|alias|series|seriesPart|season|status|timestamp|ownStatus|filmId|timePerUnit|totalTime|started|finished|genre|tag|studio|staff|volumeEstimated|volume|units|publishStatus|broadcast|language|dubLanguage|subLanguage|stream|relation|allRelation|pinned)=("[^"]*"|[^" ]*)))?)/g;
const propertyMap = {
    id: "_id",
    alias: "aliases",
    genre: "genres",
    tag: "tags",
    language: "languages",
    dubLanguage: "dubLanguages",
    subLanguage: "subLanguages",
    stream: "streams",
    relation: "relations",
    allRelation: "allRelations",
};

function CardList() {
    const { type } = useParams();
    const { setAdditionalRightElements } = useOutletContext();
    const location = useLocation();
    const navigate = useNavigate();
    const { fullTableData } = useContext(TableDataContext);
    const [search, setSearch] = useState("");
    const [filters, setFilters] = useState({
        search: ["name"],
        status: [],
        publishStatus: [],
        ownStatus: []
    });
    const tableData = doFilterAndSearch(Object.values(fullTableData[type] ?? {}), search, {...filters});
    const [cards, setCards] = useState(["aliases", "series", "time", "progress"]);
    const [updateListSignal, setUpdateListSignal] = useState(0);

    function doFilterAndSearch(data, search, filters) {
        try {
            const propertySpecifiers = [];
            (search.match(propertySpecifierRegex) ?? []).map(s => s.trim()).forEach(specifier => {
                const property = specifier.replace(propertySpecifierRegex, "$1");
                propertySpecifiers.push([property in propertyMap ? propertyMap[property] : property, new RegExp(specifier.replace(propertySpecifierRegex, "$2").replace(/^"|"$/g, ""), "i")]);
            });
            search = search.replace(propertySpecifierRegex, "");
            const searchRegex = new RegExp(search, "i");
            data = data
                .filter(data => {
                    if (filters.status.length && !filters.status.includes(data.status))
                        return false;
                    if (filters.publishStatus.length && !filters.publishStatus.includes(data.publishStatus))
                        return false;
                    if (filters.ownStatus.length && !filters.ownStatus.includes(data.ownStatus))
                        return false;
                    for (let i = 0; i < propertySpecifiers.length; i++) {
                        const [property, specifier] = propertySpecifiers.at(i);
                        if (Array.isArray(data[property])) {
                            if (data[property].length === 0)
                                return false;
                            if (typeof data[property][0] === "string" && !data[property].some(s => specifier.test(s)))
                                return false;
                        } else if (typeof data[property] === "object") {
                            if (property === "streams" && !Object.keys(data[property]).some(url => specifier.test(url)))
                                return false;
                            if (["languages", "subLanguages", "dubLanguages"].includes(property) && !Object.keys(data[property]).some(code => specifier.test(getLanguageName(code))))
                                return false;
                            if (["relations", "allRelations"].includes(property)
                                && !Object.values(data[property]).some(relations => Object.entries(relations).some(([id, relation]) => specifier.test(id) || specifier.test(relation.name))))
                                return false;
                        } else if (!specifier.test(data[property])) {
                            return false;
                        }
                    }
                    return true;
                })
                .filter(data => filters.search.some(filter => searchRegex.test(data[filter])))
                .sort((data1, data2) => {
                    if (data1.pinned && !data2.pinned)
                        return -1;
                    if (!data1.pinned && data2.pinned)
                        return 1;
                    return data1.name.localeCompare(data2.name);
                });
            return data;
        } catch (e) {
            console.error(e);
            return data;
        }
    }

    useEffect(() => {
        setAdditionalRightElements(
            <>
                <Link to={`/${type}/audit_log`}>Audit Log</Link>
                <button onClick={() => setUpdateListSignal(updateListSignal+1)}>Update Listed</button>
                <button onClick={() => updateAll(type)}>Update {capitalizeFirstLetter(type)}</button>
            </>
        );
        return () => {
            setAdditionalRightElements(<></>);
        }
    }, [type, updateListSignal, setAdditionalRightElements, location.pathname]);

    useEffect(() => {
        if (!updateListSignal)
            return;
        updateListed(type, tableData.map((item) => item._id));
    }, [updateListSignal]);

    useEffect(() => {
        if (!mediaTypes.includes(type))
            navigate("/");
    }, [type]);

    useEffect(() => {
        function handleClickOutside(event) {
            let element = document.querySelector(".cards .dropdown>.dropdown-content[style*='display: grid']");
            if (element && !element.parentElement.contains(event.target)) {
                element.style.display = "none";
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        }
    }, []);

    function handleClickDropdown(event) {
        let element = event.target.parentElement.querySelector(".dropdown-content");
        element.style.display = element.style.display === "grid" ? "none" : "grid";
    }

    return (
        <>
            <div className={"cards"}>
                <div className={"horizontal"}>
                    <div className={"dropdown"} id={"cards-dropdown"}>
                        <button onClick={handleClickDropdown}>Cards</button>
                        <div className={"dropdown-content"} tabIndex={-1} onChange={() => {
                            let cards = [];
                            document.querySelectorAll("#cards-dropdown .dropdown-content input").forEach(input => {
                                if (input.checked)
                                    cards.push(input.name);
                            });
                            setCards(cards);
                        }}>
                            <label><input type={"checkbox"} name={"aliases"} defaultChecked={true} />Aliases</label>
                            <label><input type={"checkbox"} name={"series"} defaultChecked={true} />Series</label>
                            <label><input type={"checkbox"} name={"part"} />Part</label>
                            <label><input type={"checkbox"} name={"genres"} />Genres</label>
                            <label><input type={"checkbox"} name={"tags"} />Tags</label>
                            <label><input type={"checkbox"} name={"status"} />Status</label>
                            <label><input type={"checkbox"} name={"publishStatus"} />Publish Status</label>
                            <label><input type={"checkbox"} name={"owning"} />Owning</label>
                            <label><input type={"checkbox"} name={"published"} />Published</label>
                            <label><input type={"checkbox"} name={"studio"} />Studio</label>
                            <label><input type={"checkbox"} name={"staff"} />Staff</label>
                            <label><input type={"checkbox"} name={"languages"} />Languages</label>
                            <label><input type={"checkbox"} name={"subLanguages"} />Sub Languages</label>
                            <label><input type={"checkbox"} name={"dubLanguages"} />Dub Languages</label>
                            <label><input type={"checkbox"} name={"streams"} />Streams</label>
                            <label><input type={"checkbox"} name={"broadcast"} />Broadcast</label>
                            <label><input type={"checkbox"} name={"time"} defaultChecked={true} />Time</label>
                            <label><input type={"checkbox"} name={"progress"} defaultChecked={true} />Progress</label>
                        </div>
                    </div>
                    <input className="fill" placeholder={"Search"} onChange={e => setSearch(e.target.value)}></input>
                    <div className={"dropdown"} id={"filter-dropdown"}>
                        <button onClick={handleClickDropdown}>Filter</button>
                        <div className={"dropdown-content right"} id={"search-filter-dropdown"} tabIndex={-1}>
                            <div className={"subdropdown"}>
                                <label>Search</label>
                                <div className={"dropdown-content right"} tabIndex={-1} onChange={() => {
                                    let searchFilter = [];
                                    document.querySelectorAll("#search-filter-dropdown .dropdown-content input").forEach(input => {
                                        if (input.checked)
                                            searchFilter.push(input.name);
                                    });
                                    setFilters({...filters, search: searchFilter});
                                }}>
                                    <label><input type={"checkbox"} name={"name"} defaultChecked={true} />Name</label>
                                    <label><input type={"checkbox"} name={"aliases"} />Aliases</label>
                                    <label><input type={"checkbox"} name={"series"} />Series</label>
                                    <label><input type={"checkbox"} name={"genres"} />Genres</label>
                                    <label><input type={"checkbox"} name={"tags"} />Tags</label>
                                    <label><input type={"checkbox"} name={"studio"} />Studio</label>
                                    <label><input type={"checkbox"} name={"staff"} />Staff</label>
                                    <label><input type={"checkbox"} name={"_id"} />ID</label>
                                    <label><input type={"checkbox"} name={"filmId"} />Film ID</label>
                                </div>
                            </div>
                            <div className={"subdropdown"} id={"status-filter-dropdown"}>
                                <label>Status</label>
                                <div className={"dropdown-content right"} tabIndex={-1} onChange={() => {
                                    let statusFilter = [];
                                    document.querySelectorAll("#status-filter-dropdown .dropdown-content input").forEach(input => {
                                        if (input.checked)
                                            statusFilter.push(input.name);
                                    });
                                    setFilters({...filters, status: statusFilter});
                                }}>
                                    {statusValues.map(value => <label key={value}><input type={"checkbox"} name={value} />{capitalizeFirstLetter(value)}</label>)}
                                </div>
                            </div>
                            <div className={"subdropdown"} id={"publish-status-filter-dropdown"}>
                                <label>Publish Status</label>
                                <div className={"dropdown-content right"} tabIndex={-1} onChange={() => {
                                    let publishStatusFilter = [];
                                    document.querySelectorAll("#publish-status-filter-dropdown .dropdown-content input").forEach(input => {
                                        if (input.checked)
                                            publishStatusFilter.push(input.name);
                                    });
                                    setFilters({...filters, publishStatus: publishStatusFilter});
                                }}>
                                    {Object.values(publishStatusValues).map(value => <label key={value}><input type={"checkbox"} name={value} />{capitalizeFirstLetter(value)}</label>)}
                                </div>
                            </div>
                            <div className={"subdropdown"} id={"own-status-filter-dropdown"}>
                                <label>Own Status</label>
                                <div className={"dropdown-content right"} tabIndex={-1} onChange={() => {
                                    let ownStatusFilter = [];
                                    document.querySelectorAll("#own-status-filter-dropdown .dropdown-content input").forEach(input => {
                                        if (input.checked)
                                            ownStatusFilter.push(input.name);
                                    });
                                    setFilters({...filters, ownStatus: ownStatusFilter});
                                }}>
                                    {ownStatusValues.map(value => <label key={value}><input type={"checkbox"} name={value} />{capitalizeFirstLetter(value)}</label>)}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <table className={"card-list"}>
                    <thead>
                       <tr>
                           <th>Cover</th>
                           <th>Name</th>
                           <th>Aliases</th>
                           <th>Series</th>
                           <th>Time</th>
                           <th>Progress</th>
                       </tr>
                    </thead>
                    <tbody>
                        {tableData.map(item => (
                            <tr key={item._id} className={getPublishStatusClass(item.publishStatus)}>
                                <td>
                                    <img src={item.cover} width={100} alt="Card Cover Image" onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/>
                                </td>
                                <td>
                                    <Link to={`show/` + item._id}>{item.name}</Link>
                                </td>
                                {cards.includes("aliases") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Aliases</span>
                                            {item.aliases.join(", ")}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("series") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Series</span>
                                            {item.series}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("part") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Part</span>
                                            {item.seriesPart === item.season ? item.seriesPart : `Part: ${item.seriesPart} Season: ${item.season}`}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("genres") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Genres</span>
                                            {item.genres.join(", ")}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("tags") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Tags</span>
                                            {(item.tags ?? []).join(", ")}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("status") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Status</span>
                                            {capitalizeFirstLetter(item.status)}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("publishStatus") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Publish Status</span>
                                            {capitalizeFirstLetter(item.publishStatus)}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("owning") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Owning</span>
                                            {item.filmId >= 0 ?
                                                <Link to={getOwnedFilmUrl(item.filmId)} target={"_blank"}>{`${item.filmId} (${capitalizeFirstLetter(item.ownStatus)})`}</Link>
                                                : <>{capitalizeFirstLetter(item.ownStatus)}</>
                                            }
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("published") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Published</span>
                                            {item.started + " - " + item.finished}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("studio") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Studio</span>
                                            {item.studio.join(", ")}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("staff") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Staff</span>
                                            {item.staff.join(", ")}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("languages") ?
                                    <td>
                                        <span className={"language-images"}>
                                            <span className='cards-icon'>Languages</span>
                                            {Object.entries(item.languages).map(([langCode, lang], index) => (
                                                <img className={`flag ${getPublishStatusClass(lang.status)}`} key={index} src={getLanguageImage(langCode)} alt={`Language ${getLanguageName(langCode)} Image`} />
                                            ))}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("subLanguages") ?
                                    <td>
                                        <span className={"language-images"}>
                                            <span className='cards-icon'>Sub Languages</span>
                                            {Object.entries(item.subLanguages).map(([langCode, lang], index) => (
                                                <img className={`flag ${getPublishStatusClass(lang.status)}`} key={index} src={getLanguageImage(langCode)} alt={`Language ${getLanguageName(langCode)} Image`} />
                                            ))}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("dubLanguages") ?
                                    <td>
                                        <span className={"language-images"}>
                                            <span className='cards-icon'>Dub Languages</span>
                                            {Object.entries(item.dubLanguages).map(([langCode, lang], index) => (
                                                <img className={`flag ${getPublishStatusClass(lang.status)}`} key={index} src={getLanguageImage(langCode)} alt={`Language ${getLanguageName(langCode)} Image`} />
                                            ))}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("streams") ?
                                    <td>
                                        <span className={"language-images"}>
                                            <span className='cards-icon'>Streams</span>
                                            {Object.entries(item.streams ?? {}).map(([link, stream], index) => <Link to={link} target={"_blank"}><img className={"stream-small"} key={index} src={stream.cover} alt={`Streaming Platform Cover Image`} /></Link>)}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("broadcast") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Broadcast</span>
                                            {item.broadcast}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("time") ?
                                    <td>
                                        <span>
                                            <span className='cards-icon'>Time</span>
                                            {item.timePerUnit} | {item.totalTime}
                                        </span>
                                    </td> : <></>
                                }
                                {cards.includes("progress") ?
                                    <td>
                                        <progress max={item.volume} value={item.timestamp}></progress>
                                        {item.timestamp} of {item.volume}{item.volumeEstimated ? "?" : ""} {item.units} ({Math.round(Number(item.timestamp)/Number(item.volume)*100)}%)
                                    </td> : <></>
                                }
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <Outlet />
        </>
    )
}

export default CardList