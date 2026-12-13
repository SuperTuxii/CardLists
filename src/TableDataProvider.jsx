import {useContext, useEffect, useState} from "react";
import {WebsocketContext, TableDataContext, getDbAPI} from "./WebsocketContext.js";

export function TableDataProvider({ children }) {
    const socket = useContext(WebsocketContext);
    const [fullTableData, setFullTableData] = useState({});

    useEffect(() => {
        function refreshInfo(refreshData) {
            let tableData = {...fullTableData};
            for (let data of refreshData) {
                if (data._id in tableData)
                    tableData[data._id] = {...tableData[data._id], ...data};
                else
                    tableData[data._id] = data;
            }
            setFullTableData(tableData);
        }
        socket.on("refresh", refreshInfo);
        return () => {
            socket.off("refresh", refreshInfo);
        }
    }, [socket, fullTableData]);

    useEffect(() => {
        socket.on("connect",() => {
            console.log("Connection")
        });

        getDbAPI({
            filter: {},
            sort: { name: 1 }
        }).then(data => setFullTableData(Object.fromEntries(data.map(entry => [entry._id, entry]))));

        return () => {
            socket.off("connect");
        }
    }, []);

    return (
        <TableDataContext.Provider value={{ fullTableData, setFullTableData }}>
            {children}
        </TableDataContext.Provider>
    );
}