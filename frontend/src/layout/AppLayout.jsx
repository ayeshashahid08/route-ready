import TopBar from "./TopBar";
import "./layout.css";

/* Wraps every signed-in area: the graphite top bar, then the page on a light background. */
export default function AppLayout({ children }) {
  return (
    <div className="app">
      <TopBar />
      <main className="app-main">{children}</main>
    </div>
  );
}
