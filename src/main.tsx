import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import App from "./App";
import "./index.css";
import "./styles/refine.css";
import "./utils/i18n";
import { initializeObservability } from "./observability";

initializeObservability();

const router = createBrowserRouter([{ path: "*", element: <App /> }]);

const root = ReactDOM.createRoot(
  document.getElementById("root") as HTMLElement
);
root.render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);
