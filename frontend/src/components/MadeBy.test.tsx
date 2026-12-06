import { expect, test } from "bun:test";
import { render, waitFor } from "@testing-library/react";
import { dishArt } from "./dishArt";
import { Turkey } from "./MadeBy";

test("a turkey given two sayings says them in turn", async () => {
  const { container } = render(<Turkey art={dishArt("turkey")} says={["Goble! Goble!", "Gobble! Gobble!"]} every={30} />);
  const says = () => container.querySelector(".speech")?.textContent;
  expect(says()).toBe("Goble! Goble!");
  await waitFor(() => expect(says()).toBe("Gobble! Gobble!"));
  await waitFor(() => expect(says()).toBe("Goble! Goble!"));
});

test("a turkey given one saying keeps it", () => {
  const { container } = render(<Turkey art={dishArt("turkey")} says="gobble gobble" />);
  expect(container.querySelector(".speech")?.textContent).toBe("gobble gobble");
});
