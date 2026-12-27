import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Keeper from "../src/components/shared/Keeper";

it("rests only when idle and yields to tasks and visitors", () => {
  const pose = (props: Partial<React.ComponentProps<typeof Keeper>>) =>
    renderToStaticMarkup(
      <Keeper activity="rest" idle="asleep" pleased={false} {...props} />,
    );
  expect(pose({})).toContain("ck-doze");
  expect(pose({})).not.toContain("ck-blink");
  expect(pose({ idle: "attentive" })).toContain('data-idle="attentive"');
  for (const props of [
    { activity: "listen" },
    { activity: "draw" },
    { pleased: true },
    { visitor: "owl" },
  ] as const) {
    expect(pose(props)).not.toContain("data-idle");
  }
});

it("distinguishes the direction of speech with still poses", () => {
  const speak = renderToStaticMarkup(
    <Keeper activity="speak" pleased={false} />,
  );
  const listen = renderToStaticMarkup(
    <Keeper activity="listen" pleased={false} />,
  );
  expect(speak).toContain("ck-voice");
  expect(speak).toContain("ck-gesture");
  expect(speak).not.toContain("ck-cup-ear");
  expect(listen).toContain("ck-cup-ear");
  expect(listen).not.toContain("ck-voice");
});

it("answers with a nod or raised eyebrows and keeps celebration for creations", () => {
  for (const idle of ["nod", "curious"] as const) {
    const pose = renderToStaticMarkup(
      <Keeper activity="rest" idle={idle} pleased={false} />,
    );
    expect(pose).toContain('data-idle="' + idle + '"');
    expect(pose).not.toContain("ck-delight");
    expect(pose).not.toContain("ck-tada");
  }
});
