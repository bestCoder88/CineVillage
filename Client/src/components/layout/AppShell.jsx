import { Outlet } from "react-router-dom";
import { Header } from "./Header";
import { Footer } from "./Footer";
import "./styles/layout.css";

export function AppShell() {
  return (
    <div className="cv-page">
      <Header />
      <main className="cv-main">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
