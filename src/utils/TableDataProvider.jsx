import {useContext, useEffect, useState} from "react";
import {WebsocketContext, TableDataContext, getDbAPI} from "./WebsocketContext.js";
import {mediaTypes} from "../../common/constants.js";

export function TableDataProvider({ children }) {
    const socket = useContext(WebsocketContext);
    const [fullTableData, setFullTableData] = useState({});

    useEffect(() => {
        function refreshInfo(refreshData) {
            let tableData = {...fullTableData};
            for (let data of refreshData) {
                if (data._id in tableData[data.type])
                    tableData[data.type][data._id] = {...tableData[data.type][data._id], ...data};
                else
                    tableData[data.type][data._id] = data;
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

        Promise.all(mediaTypes.map(async (type) => {
            const data = await getDbAPI({
                type: type,
                filter: {},
                sort: {name: 1}
            });
            return [type, Object.fromEntries(data.map(entry => [entry._id, entry]))];
        })).then(typeTables => setFullTableData(Object.fromEntries(typeTables)));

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