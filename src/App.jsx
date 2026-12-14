import {createBrowserRouter, Link, RouterProvider} from 'react-router';
import Home from "./Home.jsx";
import AddPopup from "./AddPopup.jsx";
import CardPopup from "./CardPopup.jsx";
import EditPopup from "./EditPopup.jsx";
import ImportPopup from "./ImportPopup.jsx";
import AuditLogPopup from "./AuditLogPopup.jsx";
import './App.css';
import {TableDataProvider} from "./TableDataProvider.jsx";


function App() {
    let router = createBrowserRouter([
        {
            path: "/",
            Component: Home,
            children: [
                {
                    path: "add",
                    Component: AddPopup
                },
                {
                    path: "add/:id",
                    Component: AddPopup
                },
                {
                    path: "import",
                    Component: ImportPopup
                },
                {
                    path: "show/:id",
                    Component: CardPopup
                },
                {
                    path: "edit/:id",
                    Component: EditPopup
                },
                {
                    path: "audit_log",
                    Component: AuditLogPopup
                }
            ]
        },
        {
            path: "*",
            Component: () => (
                <>
                    <nav>
                        <Link to="/">Home</Link>
                        <Link to="/add">Add Anime</Link>
                    </nav>
                    <h1>Not a site</h1>
                </>
            )
        }
    ]);

    return (
        <TableDataProvider>
            <RouterProvider router={router} />
        </TableDataProvider>
    );
}

export default App
