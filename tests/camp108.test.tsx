import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Keeper from "../src/components/shared/Keeper";
import ArtView from "../src/components/chat/ArtView";

it("keeps activity props distinct from the idle Keeper", () => {
  const idle = renderToStaticMarkup(<Keeper activity="rest" pleased={false} />);
  for (const [activity, prop] of [
    ["read", "ck-reader"],
    ["think", "ck-idea"],
    ["draw", "ck-brushlight"],
    ["music", "ck-chord"],
  ] as const) {
    const pose = renderToStaticMarkup(
      <Keeper activity={activity} pleased={false} />,
    );
    expect(pose).toContain(prop);
    expect(idle).not.toContain(prop);
    if (activity === "read") expect(pose).not.toContain("ck-brush");
  }
});
it("offers an image with a mismatch for inspection without celebrating", () => {
  const pose = renderToStaticMarkup(
    <Keeper
      activity="rest"
      pleased
      reply={{
        role: "assistant",
        content: "",
        media: {
          kind: "image",
          id: 8,
          prompt: "a bird",
          seed: 42,
          check: { match: false, note: "The bird is missing." },
        },
      }}
    />,
  );
  expect(pose).toContain("ck-offering");
  expect(pose).not.toContain("ck-tada");
  expect(pose).not.toContain("ck-delight");
});
it("does not decode fullscreen images or create extra map canvases in the transcript", () => {
  for (const kind of ["image", "map"] as const) {
    const markup = renderToStaticMarkup(
      <ArtView kind={kind}>
        {kind === "image" ? <img alt="A bird" src="bird.png" /> : <canvas />}
      </ArtView>,
    );
    expect(markup).toContain("View " + kind + " fullscreen");
    expect(markup).not.toMatch(/<img|<canvas|<dialog/);
  }
});
