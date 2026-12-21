import {createBrowserRouter, Link, RouterProvider} from 'react-router';
import RootLayout from "./RootLayout.jsx";
import HomePage from "./HomePage.jsx";
import CardList from "./CardList.jsx";
import AddPopup from "./AddPopup.jsx";
import CardPopup from "./CardPopup.jsx";
import EditPopup from "./EditPopup.jsx";
import AuditLogPopup from "./AuditLogPopup.jsx";
import './style/App.css';
import {TableDataProvider} from "./utils/TableDataProvider.jsx";


function App() {
    let router = createBrowserRouter([
        {
            path: "/",
            Component: RootLayout,
            children: [
                {
                    index: true,
                    Component: HomePage
                },
                {
                    path: ":type",
                    Component: CardList,
                    children: [
                        {
                            path: "add/:id?",
                            Component: AddPopup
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
                            path: "audit_log/:id?",
                            Component: AuditLogPopup
                        }
                    ]
                }
            ]
        },
        {
            path: "*",
            Component: () => (
                <>
                    <nav>
                        <Link to="/">Home</Link>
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
