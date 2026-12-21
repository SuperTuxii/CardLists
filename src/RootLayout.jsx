import {Link, Outlet, useLocation} from "react-router";
// import CardList from "./CardList.jsx";
import axios from "axios";
import {ToastContainer} from "react-toastify";
// import {useState} from "react";
import {updateAllTypes} from "./utils/WebsocketContext.js";
import {mediaTypes} from "../common/constants.js";
import {useEffect, useState} from "react";
import {capitalizeFirstLetter} from "../common/utils.js";

axios.defaults.validateStatus = () => true;

function RootLayout() {
    const location = useLocation();
    const [additionalRightElements, setAdditionalRightElements] = useState(<></>);
    const typeMatch = location.pathname.match(/^\/(\w+)(?:\/|$)/);
    const type = typeMatch ? typeMatch[1] : undefined;

    useEffect(() => {
        function handleClickOutside(event) {
            let element = document.querySelector("nav .dropdown>.dropdown-content[style*='display: grid']");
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
            <nav>
                <div className={"left"}>
                    <Link to="/">Home</Link>
                    <div className={"dropdown"} id={"media-dropdown"}>
                        <button onClick={handleClickDropdown}>List</button>
                        <div className={"dropdown-content"} tabIndex={-1}>
                            {mediaTypes.map((type) => <Link to={`/${type}`} key={type} onClick={handleClickDropdown}>{capitalizeFirstLetter(type)}</Link>)}
                        </div>
                    </div>
                    <Link to={`/${type ?? mediaTypes[0]}/add`}>Add</Link>
                </div>
                <div className={"center"}>

                </div>
                <div className={"right"}>
                    {additionalRightElements}
                    <button onClick={updateAllTypes}>Update All</button>
                </div>
            </nav>
            <Outlet context={{ setAdditionalRightElements }}/>
            <ToastContainer theme={"dark"} autoClose={2500} closeOnClick />
        </>
    )
}

export default RootLayout