import {Link, useNavigate, useParams} from "react-router";
import './style/Popup.css';
import {useContext, useEffect, useMemo, useState} from "react";
import {editAPI, TableDataContext} from "./utils/WebsocketContext.js";
import {FALLBACK_COVER_SRC, mediaTypes, ownStatusValues, statusValues} from "../common/constants.js";
import {capitalizeFirstLetter} from "../common/utils.js";

function EditForm({ type, id, data }) {
    const navigate = useNavigate();
    const [status, setStatus] = useState(data.status ?? "queue");
    const [timestamp, setTimestamp] = useState(data.timestamp ?? 0);
    const [ownStatus, setOwnStatus] = useState(data.ownStatus ?? "unknown");
    const [filmId, setFilmId] = useState(data.filmId ?? -1);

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

    return (
        <form id="animeInfo" className={"no-border"} style={{display: "block"}} onSubmit={(e) => {
            e.preventDefault();
            document.getElementById("timestamp").disabled = false;
            document.getElementById("filmId").disabled = false;
            editAPI(type, id, Object.fromEntries(new FormData(document.getElementById("animeInfo")).entries())).then(() => navigate(`/${type}/show/${id}`));
        }}>
            <h3 id="name" style={Array.isArray(data.name) ? {display: "none"} : {}}>{data.name}</h3>
            <select className="fill" style={Array.isArray(data.name) ? {display: "block"} : {}} name={"name"} id={"name"}>
                {Array.isArray(data.name) ? data.name.map((name, index) => <option key={index} value={name}>{name}</option>) : <></>}
            </select>
            <div className="horizontal">
                <div className="table">
                    <div className="row">
                        <label>Series: </label>
                        <input className="fill" type={"text"} defaultValue={data.series} name={"series"} id={"series"} required/>
                    </div>
                    <div className="row">
                        <label>Series Part: </label>
                        <input className="fill" type={"number"} min={1} defaultValue={data.seriesPart} name={"seriesPart"} id={"seriesPart"} required/>
                    </div>
                    <div className="row">
                        <label>Season: </label>
                        <input className="fill" type={"number"} min={0} step={0.25} defaultValue={data.season} name={"season"} id={"season"} required/>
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
                <Link to={data.url} target={"_blank"}><img id="cover" src={data.cover} alt={"Cover of the anime to add"} onError={(e) => e.currentTarget.src = FALLBACK_COVER_SRC}/></Link>
            </div>
            <input type="submit" value="Save Changes" id={"submit"} />
        </form>
    )
}

function EditPopup() {
    const { type, id } = useParams();
    const navigate = useNavigate();
    const { fullTableData } = useContext(TableDataContext);
    const data = useMemo(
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
            <Link to={`/${type}/show/${id}`}>
                <div id="overlay"></div>
            </Link>
            <div id="popup">
                {data ? <EditForm type={type} id={id} data={data} /> : <div className="vertical"><div className="spinner" /></div>}
            </div>
        </>
    )
}

export default EditPopup