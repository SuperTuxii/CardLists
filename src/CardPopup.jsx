import {useContext, useEffect, useMemo} from "react";
import {Link, useNavigate, useParams} from "react-router";
import './style/Popup.css';
import {TableDataContext, updateInfo, setPinned} from "./utils/WebsocketContext.js";
import {
    capitalizeFirstLetter,
    getLanguageImage,
    getLanguageName,
    getOwnedFilmUrl,
    getPublishStatusClass
} from "../common/utils.js";
import {FALLBACK_COVER_SRC, mediaTypes} from "../common/constants.js";

function CardInformation({ type, id, item, fullTableData }) {
    const navigate = useNavigate();
    const isInDB = (type, id) => type in fullTableData && id in fullTableData[type];
    return <>
        <div className={"top-left-items"}>
            <button onClick={() => setPinned(type, id, !item.pinned)}>{item.pinned ? "Unpin" : "Pin"}</button>
        </div>
        <div className={"top-right-items"}>
            <Link to={`/${type}/edit/${id}`}><button>Edit</button></Link>
            <button onClick={() => updateInfo(item)}>Update</button>
        </div>
        <h2 id="name">{item.name}</h2>
        <div className="horizontal">
            <div className="table">
                <div className="row">
                    <label>Aliases</label>
                    <ul>
                        {
                            (item.aliases ?? []).map((item, index) => <li key={index}>{item}</li>)
                        }
                    </ul>
                </div>
                <div className="row">
                    <label>Series</label>
                    <label>{item.series}</label>
                </div>
                <div className="row">
                    <label>Part</label>
                    <label>{item.seriesPart === item.season ? item.seriesPart : `Part: ${item.seriesPart} Season: ${item.season}`}</label>
                </div>
                {type === "anime" ?
                    <div className="row">
                        <label>Time</label>
                        <label>{item.timePerUnit} | {item.totalTime}</label>
                    </div>
                    : <></>
                }
                {item.volumes && item.chapters ?
                    <div className="row">
                        <label>Volumes</label>
                        <label>{item.volumes} {item.units} / {item.chapters} chapters</label>
                    </div>
                    : <></>
                }
                <div className="row">
                    <label>Progress</label>
                    <label>{item.timestamp} of {item.volume}{item.volumeEstimated ? "?" : ""} {item.units}</label>
                </div>
                <div className="row">
                    <label>Status</label>
                    <label>{item.status ? capitalizeFirstLetter(item.status) : ""}</label>
                </div>
                <div className="row">
                    <label>Publish Status</label>
                    <label>{item.publishStatus ? capitalizeFirstLetter(item.publishStatus) : ""}</label>
                </div>
                <div className="row">
                    <label>Owning</label>
                    <label>{item.ownStatus ?
                        item.filmId >= 0 ?
                            <Link to={getOwnedFilmUrl(item.filmId)} target={"_blank"}>{`${item.filmId} (${capitalizeFirstLetter(item.ownStatus)})`}</Link>
                            : <>{capitalizeFirstLetter(item.ownStatus)}</> :
                        ""
                    }</label>
                </div>
                <div className="row">
                    <label>Published</label>
                    <label>{item.started} - {item.finished}</label>
                </div>
                {item.genres && item.genres[0] !== "?" ?
                    <div className="row">
                        <label>Genres</label>
                        <label>{item.genres.join(", ")}</label>
                    </div>
                    : <></>
                }
                {item.tags && item.tags[0] !== "?" ?
                    <div className="row">
                        <label>Tags</label>
                        <label>{item.tags.join(", ")}</label>
                    </div>
                    : <></>
                }
                {item.studio && item.studio[0] !== "?" ?
                    <div className="row">
                        <label>Studio</label>
                        <ul>
                            {
                                item.studio.map((item, index) => <li key={index}>{item}</li>)
                            }
                        </ul>
                    </div>
                    : <></>
                }
                {item.staff && item.staff[0] !== "?" ?
                    <div className="row">
                        <label>Staff</label>
                        <ul>
                            {
                                item.staff.map((item, index) => <li key={index}>{item}</li>)
                            }
                        </ul>
                    </div>
                    : <></>
                }
                {item.broadcast ?
                    <div className="row">
                        <label>Broadcast</label>
                        <label>{item.broadcast}</label>
                    </div>
                    :<></>
                }
                {item.languages && Object.keys(item.languages).length ?
                    <div className="row">
                        <label>Languages</label>
                        <div>
                            {Object.entries(item.languages).map(([langCode, lang], index) => (
                                <img className={`flag ${getPublishStatusClass(lang.status)}`} key={index} src={getLanguageImage(langCode)} alt={`Language ${getLanguageName(langCode)} Image`} />
                            ))}
                        </div>
                    </div>
                    :<></>
                }
                {item.dubLanguages && Object.keys(item.dubLanguages).length ?
                    <div className="row">
                        <label>Dub Languages</label>
                        <div>
                            {Object.entries(item.dubLanguages).map(([langCode, lang], index) => (
                                <img className={`flag ${getPublishStatusClass(lang.status)}`} key={index} src={getLanguageImage(langCode)} alt={`Language ${getLanguageName(langCode)} Image`} />
                            ))}
                        </div>
                    </div>
                    :<></>
                }
                {item.subLanguages && Object.keys(item.subLanguages).length ?
                    <div className="row">
                        <label>Sub Languages</label>
                        <div>
                            {Object.entries(item.subLanguages).map(([langCode, lang], index) => (
                                <img className={`flag ${getPublishStatusClass(lang.status)}`} key={index} src={getLanguageImage(langCode)} alt={`Language ${getLanguageName(langCode)} Image`} />
                            ))}
                        </div>
                    </div>
                    :<></>
                }
                {item.streams && Object.keys(item.streams).length ?
                    <div className="row">
                        <label>Streams</label>
                        <div>
                            {
                                Object.entries(item.streams).map(([link, stream], index) => <Link key={index} to={link} target={"_blank"}><img className={"stream"} src={stream.cover} alt={`Streaming Platform Cover Image`} /></Link>)
                            }
                        </div>
                    </div>
                    :<></>
                }
            </div>
            <Link to={item.url} target={"_blank"}><img id="cover" src={item.cover} alt="Card Cover Image" onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/></Link>
        </div>
        {item.relations && Object.keys(item.relations).length ?
            <div>
                <h3>Relations</h3>
                {Object.entries(item.relations).map(([type, relations]) => (
                    <div key={type}>
                        <h4>{capitalizeFirstLetter(type)}</h4>
                        <ul className={"cover-list"}>
                            {Object.entries(relations).map(([id, relation]) => (
                                <li key={id} onClick={() => {
                                    if (isInDB(type, id))
                                        navigate(`/${type}/show/${id}`);
                                    else
                                        navigate(`/${type}/add/${id}`);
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
        {item.allRelations && Object.keys(item.allRelations).length && Object.entries(item.allRelations)
            .some(([type, relations]) => !(type in item.relations) || Object.keys(relations).some(id => !(id in item.relations[type]))) ?
            <div>
                <h3>All Relations</h3>
                {Object.entries(item.allRelations).map(([type, relations]) => (
                    <div key={type}>
                        <h4>{capitalizeFirstLetter(type)}</h4>
                        <ul className={"cover-list"}>
                            {Object.entries(relations).map(([id, relation]) => (
                                <li key={id} onClick={() => {
                                    if (isInDB(type, id))
                                        navigate(`/${type}/show/${id}`);
                                    else
                                        navigate(`/${type}/add/${id}`);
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
    </>
}

function CardPopup() {
    const { type, id } = useParams();
    const navigate = useNavigate();
    const { fullTableData } = useContext(TableDataContext);
    const item = useMemo(
        () => type in fullTableData ? fullTableData[type][id] : null,
        [type, id, fullTableData]
    );

    const isInDB = (type, id) => type in fullTableData && id in fullTableData[type];

    useEffect(() => {
        if (!mediaTypes.includes(type))
            navigate("/");
        if (Object.keys(fullTableData).length && !isInDB(type, id))
            navigate(`/${type}/add/${id}`);
    }, [type, id, fullTableData]);

    return (
        <>
            <Link to={`/${type}`}>
                <div id="overlay"></div>
            </Link>
            <div id="popup">
                {item ?
                    <CardInformation type={type} id={id} item={item} fullTableData={fullTableData} /> :
                    <div className="vertical"><div className="spinner" /></div>
                }
            </div>
        </>
    );
}

export default CardPopup