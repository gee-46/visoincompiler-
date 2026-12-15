import { test, expect } from "@playwright/test";
test("design and workflow", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 300));
  });
  await p.goto("/");
  await p.waitForSelector("h1");
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(700);
  for (const [width, height] of [
    [1440, 960],
    [1100, 768],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.screenshot({ path: "../docs/home-" + width + ".png" });
  }
  await p.setViewportSize({ width: 1360, height: 900 });
  await p.getByRole("navigation").getByText("Playground").click();
  await p.locator("#playground canvas").waitFor();
  await p.getByText("Gear transmission", { exact: true }).first().click();
  await p.locator("#playground canvas").waitFor();
  await p.getByText("Start drawing").click();
  const btn = (name: string) => p.getByRole("button", { name, exact: true });
  const sketch = p.locator("#sketch");
  await sketch.waitFor();
  async function point(x: number, y: number) {
    return sketch.evaluate(
      (e, [x, y]) => {
        const p = new DOMPoint(x, y).matrixTransform(
          (e as SVGSVGElement).getScreenCTM()!,
        );
        return [p.x, p.y];
      },
      [x, y],
    );
  }
  async function draw(name: string, x: number, y: number, u = x, v = y) {
    await btn(name).click();
    const [a, b] = await point(x, y),
      [c, d] = await point(u, v);
    await p.mouse.move(a, b);
    await p.mouse.down();
    await p.mouse.move(c, d, { steps: 4 });
    await p.mouse.up();
  }
  await draw("anchor", 300, 90);
  await draw("rod", 300, 90, 510, 380);
  await draw("circle", 510, 380, 552, 380);
  await p.getByLabel("Project name").fill("Lab benchmark");
  await p.screenshot({ path: "../docs/drawing.png" });
  await btn("Compile drawing").click();
  await p.locator("canvas").waitFor({ timeout: 18000 });
  await p
    .getByLabel("Camera", { exact: true })
    .filter({ visible: true })
    .last()
    .selectOption("Front");
  await btn("Explode").click();
  await p.getByLabel("Camera", { exact: true }).last().selectOption("Iso");
  await p.waitForTimeout(1500);
  await p.screenshot({ path: "../docs/model.png" });
  await p.getByLabel("Mass (kg)").fill("1.2");
  await btn("Simulation").click();
  await btn("Play").click();
  await p.waitForTimeout(1200);
  await btn("Pause").click();
  await btn("Analytics").click();
  await expect(p.locator("code")).not.toHaveText("0.000 s");
  const csv = p.waitForEvent("download");
  await btn("CSV ↓").click();
  expect((await csv).suggestedFilename()).toContain(".csv");
  const saved = p.waitForResponse(
    (r) => r.url().endsWith("/api/projects") && r.request().method() === "POST",
  );
  await btn("Save").click();
  const { id } = await (await saved).json();
  await expect(p.getByRole("status")).toContainText("Saved");
  await btn("Export").click();
  const download = p.waitForEvent("download");
  await btn("GLB").click();
  expect((await download).suggestedFilename()).toContain(".glb");
  await btn("Projects").click();
  await btn("Lab benchmark").first().click();
  await expect(p.getByLabel("Project name")).toHaveValue("Lab benchmark");
  await p
    .locator("input[type=file]")
    .setInputFiles("../backend/tests/sketch.png");
  await expect(p.getByRole("status")).toContainText("Check", {
    timeout: 15000,
  });
  await btn("3D Model").click();
  await p.locator("canvas").waitFor();
  await p.getByLabel("Rendering").selectOption("Engineering");
  await p.waitForTimeout(300);
  await p.getByLabel("Rendering").selectOption("Studio");
  await p.setViewportSize({ width: 390, height: 844 });
  await btn("Inspector").click();
  await p.waitForTimeout(350);
  await p.screenshot({ path: "../docs/mobile.png" });
  await p.request.delete("/api/projects/" + id);
  expect(errors).toEqual([]);
});
test("gears render and run", async ({ page: p }) => {
  await p.setViewportSize({ width: 1440, height: 920 });
  await p.goto("/#workspace/5");
  await p.getByText("Simulation", { exact: true }).click();
  await p.getByRole("button", { name: "Play", exact: true }).click();
  await p.waitForTimeout(600);
  const before = Number(await p.locator("canvas").getAttribute("data-frame"));
  const start = Date.now();
  const fps = await p.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let frames = 0,
          start = performance.now();
        function next(now: number) {
          frames++;
          if (now - start >= 2500) resolve((1000 * frames) / (now - start));
          else requestAnimationFrame(next);
        }
        requestAnimationFrame(next);
      }),
  );
  const after = Number(await p.locator("canvas").getAttribute("data-frame"));
  console.log(
    "Viewer frame counter/s",
    ((after - before) * 1000) / (Date.now() - start),
  );
  expect(after - before).toBeGreaterThan(2);
  console.log("Headless Edge gear simulation RAF/s", fps);
  await p.getByRole("button", { name: "Pause", exact: true }).click();
  await p.screenshot({ path: "../docs/gears.png" });
  await p.getByLabel("Rendering").selectOption("Illustration");
  await p.getByRole("button", { name: "Analytics" }).click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: "../docs/analytics.png" });
  await p.getByText("Sketch", { exact: true }).click();
  await p.getByRole("button", { name: "Export" }).click();
  const file = p.waitForEvent("download");
  await p.getByText("SVG", { exact: true }).click();
  expect((await file).suggestedFilename()).toContain(".svg");
});
