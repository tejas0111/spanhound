import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { Nav } from "./components/Nav";

const Landing = lazy(() =>
  import("./pages/Landing").then((module) => ({ default: module.Landing })),
);
const Docs = lazy(() => import("./pages/Docs").then((module) => ({ default: module.Docs })));
const Console = lazy(() =>
  import("./pages/Console").then((module) => ({ default: module.Console })),
);

function RouteFallback() {
  return (
    <div className="wrap" style={{ padding: "48px 24px" }} aria-busy="true">
      <div className="skeleton" style={{ width: "38%" }} />
      <div className="skeleton" style={{ width: "62%" }} />
      <div className="skeleton" style={{ width: "51%" }} />
    </div>
  );
}

export function App() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/docs" element={<Docs />} />
          <Route path="/app" element={<Console />} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </Suspense>
    </>
  );
}
