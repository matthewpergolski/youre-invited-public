import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { getInvite } from "./api/client";
import { YourInvitations } from "./components/YourInvitations";
import { shouldFly } from "./flight";
import { drawnTheme, loadTheme } from "./themes";
import "./styles.css";

// The page's head asks for the art beside this file, so it normally lands first. A network that holds it back holds
// the card only this long: the art then joins the page when it comes.
const LONGEST_WAIT_FOR_ART = 1000;

const root = document.getElementById("root");
// A guest's own Your invitations (backend/events/pages.py): a page with no theme, and no invitation open in it.
if (root && window.location.pathname === "/invitations") {
  createRoot(root).render(
    <StrictMode>
      <main className="page">
        <YourInvitations />
      </main>
    </StrictMode>,
  );
} else if (root && window.location.pathname === "/practice") {
  // The admin's practice invitation (backend/events/pages.py). Its code is a part of its own, which only this page loads.
  void import("./components/PracticePage").then(({ startPractice }) => createRoot(root).render(<StrictMode>{startPractice()}</StrictMode>));
} else if (root) {
  const asked = getInvite();
  const draw = () =>
    createRoot(root).render(
      <StrictMode>
        <App asked={asked} />
      </StrictMode>,
    );
  // A page with no theme draws no art. The opening flight covers the scene, so no art can be seen yet. A refusal
  // shows no scene.
  const theme = drawnTheme();
  if (theme === null || shouldFly()) draw();
  else {
    const refused = new Promise((done) => {
      void asked.then((got) => "refused" in got && done(null));
    });
    const ceiling = new Promise((done) => setTimeout(done, LONGEST_WAIT_FOR_ART));
    void Promise.race([loadTheme(theme), refused, ceiling]).then(draw);
  }
}
