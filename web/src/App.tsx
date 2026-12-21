import { Route, Routes } from "react-router-dom";
import { Nav } from "./components/Nav";
import { Console } from "./pages/Console";
import { Docs } from "./pages/Docs";
import { Landing } from "./pages/Landing";

export function App() {
  return (
    <>
      <Nav />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/docs" element={<Docs />} />
        <Route path="/app" element={<Console />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </>
  );
}
