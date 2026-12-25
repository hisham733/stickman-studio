import React from "react";
import {
  DEMO_PRODUCTION,
  StudioFilm,
  StudioPreview,
  StudioShotRenderer,
  buildStudioTimeline,
  createStudioRuntime,
  locateTimelineFrame,
} from "../src/studio";

declare const require: (name: string) => unknown;
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: React.ReactNode) => string;
};

let passed = 0;

const assert = (condition: unknown, message: string): void => {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
};

const test = (name: string, body: () => void): void => {
  body();
  passed += 1;
  process.stdout.write(`ok ${passed} - ${name}\n`);
};

declare const process: { stdout: { write: (text: string) => void } };

test("runtime registers extensible built-in libraries", () => {
  const runtime = createStudioRuntime();
  assert(runtime.characters.has("hero"), "hero character exists");
  assert(runtime.poses.list().length >= 8, "pose library populated");
  assert(runtime.expressions.list().length >= 9, "expression library populated");
  assert(runtime.motions.list().length >= 10, "motion library populated");
  assert(runtime.props.list().length >= 6, "prop library populated");
  assert(runtime.backdrops.list().length >= 6, "backdrop library populated");
  for (const id of ["establishing", "dialogue", "action", "reaction", "insert", "reveal", "transition"]) {
    assert(runtime.templates.has(id), `template ${id} registered`);
  }
});

test("registry register, replace and unregister are isolated per runtime", () => {
  const runtime = createStudioRuntime();
  const first = { id: "temp", label: "First", render: () => null };
  const second = { id: "temp", label: "Second", render: () => null };
  const unregister = runtime.props.register(first);
  assert(runtime.props.require("temp") === first, "registered item returned");
  let threw = false;
  try {
    runtime.props.register(second);
  } catch {
    threw = true;
  }
  assert(threw, "duplicate registration rejected");
  runtime.props.replace(second);
  assert(runtime.props.require("temp") === second, "replace updates item");
  unregister();
  assert(runtime.props.has("temp"), "stale unregister token keeps replacement");
  const removable = { id: "temp-removable", label: "Removable", render: () => null };
  const remove = runtime.props.register(removable);
  remove();
  assert(!runtime.props.has("temp-removable"), "unregister removes own registration");
  assert(createStudioRuntime().props.has("crate"), "new runtime unaffected");
});

test("timeline spans the full 60-second demo and locates local frames", () => {
  const timeline = buildStudioTimeline(DEMO_PRODUCTION);
  assert(timeline.fps === 30, "demo fps is 30");
  assert(timeline.durationInFrames === 1800, "demo is 1800 frames");
  assert(timeline.entries.length === DEMO_PRODUCTION.shots.length, "entry per shot");
  const first = locateTimelineFrame(timeline, 0);
  assert(first.entry.shotIndex === 0 && first.localFrame === 0, "first frame maps to shot 0");
  const boundary = locateTimelineFrame(timeline, 180);
  assert(boundary.entry.shotIndex === 1 && boundary.localFrame === 0, "boundary frame maps to shot 1");
  const last = locateTimelineFrame(timeline, 1799);
  assert(last.entry.shotIndex === timeline.entries.length - 1, "last frame maps to final shot");
  const clamped = locateTimelineFrame(timeline, 5000);
  assert(clamped.entry.shotIndex === timeline.entries.length - 1, "over-range frame clamps");
});

test("every built-in template renders through StudioShotRenderer", () => {
  const runtime = createStudioRuntime();
  const timeline = buildStudioTimeline(DEMO_PRODUCTION);
  for (const entry of timeline.entries) {
    const markup = renderToStaticMarkup(
      <StudioShotRenderer
        runtime={runtime}
        production={DEMO_PRODUCTION}
        shot={entry.shot}
        shotIndex={entry.shotIndex}
        shotCount={entry.shotCount}
        frame={Math.floor(entry.durationInFrames / 2)}
        fps={timeline.fps}
        durationInFrames={entry.durationInFrames}
      />,
    );
    assert(markup.includes("<svg"), `${entry.shot.template} renders svg`);
    if (entry.shot.title) {
      assert(markup.includes(entry.shot.title), `${entry.shot.id} title is present`);
    }
  }
});

test("registered custom template renders without modifying the renderer", () => {
  const runtime = createStudioRuntime();
  const CustomTemplate = () => <div data-custom-template="true">CUSTOM TEMPLATE OUTPUT</div>;
  runtime.templates.register({
    id: "custom-test",
    label: "Custom test",
    component: CustomTemplate,
  });
  const shot = { id: "custom-shot", template: "custom-test", durationInFrames: 12 };
  const markup = renderToStaticMarkup(
    <StudioShotRenderer
      runtime={runtime}
      production={DEMO_PRODUCTION}
      shot={shot}
      shotIndex={0}
      shotCount={1}
      frame={4}
      fps={30}
      durationInFrames={12}
    />,
  );
  assert(markup.includes('data-custom-template="true"'), "custom component rendered");
  assert(markup.includes("CUSTOM TEMPLATE OUTPUT"), "custom output present");
});

test("missing template fails clearly", () => {
  let message = "";
  try {
    renderToStaticMarkup(
      <StudioShotRenderer
        runtime={createStudioRuntime()}
        production={DEMO_PRODUCTION}
        shot={{ id: "bad", template: "does-not-exist", durationInFrames: 10 }}
        shotIndex={0}
        shotCount={1}
        frame={0}
        fps={30}
        durationInFrames={10}
      />,
    );
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assert(message.includes("does-not-exist"), "error names unknown template");
});

test("rendering is deterministic across invocations", () => {
  const runtime = createStudioRuntime();
  const timeline = buildStudioTimeline(DEMO_PRODUCTION);
  const entry = timeline.entries[2];
  const render = (frame: number): string =>
    renderToStaticMarkup(
      <StudioShotRenderer
        runtime={runtime}
        production={DEMO_PRODUCTION}
        shot={entry.shot}
        shotIndex={entry.shotIndex}
        shotCount={entry.shotCount}
        frame={frame}
        fps={timeline.fps}
        durationInFrames={entry.durationInFrames}
      />,
    );
  assert(render(30) === render(30), "same frame gives identical markup");
  assert(render(30) !== render(60), "different frame changes markup");
});

test("StudioPreview and StudioFilm use the exact same renderer component", () => {
  assert(StudioPreview === StudioFilm, "wrappers share component identity");
  assert(StudioPreview.length === StudioFilm.length, "matching signatures");
  assert(StudioPreview.name === StudioFilm.name, "matching component names");
});

process.stdout.write(`1..${passed}\n`);
