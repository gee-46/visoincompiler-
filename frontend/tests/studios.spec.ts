import { test, expect } from "@playwright/test";
test("shared studio workflows", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") {
      console.log(m.text().slice(0, 220));
      errors.push(m.text());
    }
  });
  const btn = (name: string) => p.getByRole("button", { name, exact: true });
  const shot = async (name: string) => {
    await p.waitForTimeout(570);
    await p.screenshot({ path: "../docs/" + name + ".png" });
  };
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto("/");
  await p.getByText("Start creating").click();
  await p.getByText("Mechanical & tools").waitFor();
  await shot("studios");
  for (const studio of [
    "Interior",
    "Mechanical",
    "Automotive",
    "Product",
    "Freeform",
    "Architecture",
  ]) {
    await p.goto("/#create/" + studio);
    await btn("Create project").click();
    await p.locator("canvas").first().waitFor({ timeout: 30000 });
    await shot("studio-" + studio);
    if (studio === "Interior") {
      await btn("Arrange my room").click();
      await btn("Open space").click();
      await p
        .locator(".node")
        .filter({ hasText: "Chair" })
        .first()
        .locator("button")
        .first()
        .click();
      await btn("Draft").click();
      await p
        .getByLabel("Draft command")
        .fill("Make this chair dark green and place it next to the desk.");
      await btn("Preview").click();
      await btn("Apply changes").waitFor({ timeout: 5000 });
      await shot("draft");
      await btn("Apply changes").click();
      await expect(p.getByLabel("HEX")).toHaveValue("#184931");
      await btn("Undo").click();
      await expect(p.getByLabel("HEX")).not.toHaveValue("#184931");
      await btn("Redo").click();
      const saved = p.waitForResponse(
        (r) =>
          r.url().endsWith("/studio/projects") &&
          r.request().method() === "POST",
      );
      await btn("Save").click();
      const { id } = await (await saved).json();
      await p.waitForURL("**/#design/" + id);
      await p.reload();
      await p.getByText("Queen bed", { exact: true }).first().waitFor();
      await expect(p.getByLabel("View", { exact: true })).toHaveValue(
        "Dollhouse",
      );
      await p.getByLabel("View", { exact: true }).selectOption("Plan");
      await btn("Draw wall").click();
      const box = (await p.locator("svg.plan").boundingBox())!;
      await p.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.3);
      await p.mouse.down();
      await p.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.3, {
        steps: 6,
      });
      await p.mouse.up();
      await expect(p.getByLabel("Component name")).toHaveValue("Wall");
      await btn("Undo").click();
      await expect(p.getByText("Wall", { exact: true })).toHaveCount(0);
      await p.request.delete("/api/studio/projects/" + id);
    }
    if (studio === "Mechanical") {
      await btn("Draft").click();
      await p
        .getByLabel("Draft command")
        .fill("Make the selected bolt 20 millimeters longer.");
      await btn("Preview").click();
      await btn("Apply changes").click();
      await expect(p.getByLabel("Length", { exact: true })).toHaveValue("70");
      await btn("Export").click();
      const dl = p.waitForEvent("download");
      await btn("STL").click();
      expect((await dl).suggestedFilename()).toContain(".stl");
    }
    if (studio === "Automotive") {
      await p.getByLabel("Wheelbase", { exact: true }).fill("2.8");
      await p.keyboard.press("Enter");
      await p.getByLabel("View", { exact: true }).selectOption("Left");
      await p.locator(".inspector details").last().scrollIntoViewIfNeeded();
      await shot("material-editor");
    }
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto("/#studios");
  await shot("studios-mobile");
  await p.goto("/#create/Interior");
  await btn("Create project").click();
  await shot("studio-mobile");
  expect(errors).toEqual([]);
});

test("sketch proportions, personal assets and GLB round trip", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const btn = (name: string) => p.getByRole("button", { name, exact: true });
  await p.goto("/#create/Product");
  await btn("Upload a sketch").click();
  await btn("Create project").click();
  await p.getByLabel("Profile type").selectOption("Table");
  for (const height of [100, 160]) {
    const image = await p.evaluate((h) => {
      const canvas = document.createElement("canvas");
      canvas.width = 360;
      canvas.height = 210;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 360, 210);
      ctx.lineWidth = 4;
      ctx.strokeRect(30, 15, 300, 18);
      for (const a of [44, 304]) ctx.strokeRect(a, 33, 12, h - 18);
      return canvas.toDataURL().split(",")[1];
    }, height);
    await p.getByLabel("Reference image").setInputFiles({
      name: "table.png",
      mimeType: "image/png",
      buffer: Buffer.from(image, "base64"),
    });
    await p.locator(".sketchpad image").waitFor();
    await p
      .getByPlaceholder("Optional type & material, e.g. walnut table")
      .fill("Walnut table");
    await btn("Build profile").click();
    await expect(
      p.getByRole("combobox", { name: "Finish", exact: true }),
    ).toHaveValue("Walnut");
    const h = Number(
      await p.getByLabel("Height", { exact: true }).inputValue(),
    );
    expect(h).toBeCloseTo((1400 * (height + 3)) / 303, 0);
    if (height === 100) {
      await btn("Undo").click();
      await btn("Draw or extrude").click();
      await p.getByLabel("Profile type").selectOption("Table");
    }
  }
  await p.getByLabel("Width", { exact: true }).fill("1100");
  await p.keyboard.press("Enter");
  const uploaded = p.waitForResponse(
    (r) => r.url().endsWith("studio/assets") && r.request().method() === "POST",
  );
  await btn("Save to personal library").click();
  const id = (await (await uploaded).json()).id;
  try {
    await p.goto("/#create/Interior");
    await btn("Create project").click();
    await btn("Assets").click();
    await btn("+ Table").first().click();
    await expect(p.getByLabel("Width", { exact: true })).toHaveValue("1.1");
    await expect(
      p.getByRole("combobox", { name: "Finish", exact: true }),
    ).toHaveValue("Walnut");
    await btn("Export").click();
    const dl = p.waitForEvent("download", { timeout: 10000 });
    await btn("GLB").click();
    const path = await (await dl).path();
    const { readFileSync } = await import("node:fs");
    const bytes = readFileSync(path);
    expect(bytes.subarray(0, 4).toString()).toBe("glTF");
    await btn("Import").click();
    await p.locator("[role=dialog] input[type=file]").setInputFiles({
      name: "room.glb",
      mimeType: "model/gltf-binary",
      buffer: bytes,
    });
    await expect(p.getByLabel("Component name")).toHaveValue("room.glb");
    expect(errors).toEqual([]);
  } finally {
    await p.request.delete("/api/studio/assets/" + id);
  }
});
test("lamp transfer and locked bedroom furniture", async ({ page: p }) => {
  const btn = (name: string) => p.getByRole("button", { name, exact: true });
  const field = (name: string) => p.getByLabel(name, { exact: true });
  await p.goto("/#create/Product");
  await btn("Create project").click();
  await expect(field("Component name")).toHaveValue("Lamp");
  await p.getByText("Position & rotation", { exact: true }).click();
  await field("Yaw °").fill("41");
  await p.keyboard.press("Enter");
  await btn("Walnut").click();
  const asset = p.waitForResponse(
    (r) => r.url().endsWith("studio/assets") && r.request().method() === "POST",
  );
  await btn("Save to personal library").click();
  const { id } = await (await asset).json();
  try {
    await p.goto("/#create/Interior");
    await btn("Create project").click();
    await field("View").selectOption("Plan");
    const region = p.getByRole("combobox", { name: "Region", exact: true });
    await region.selectOption("Wall north");
    await field("HEX").fill("#567890");
    await field("HEX").blur();
    await region.selectOption("Wall east");
    await expect(field("HEX")).not.toHaveValue("#567890");
    await region.selectOption("Wall north");
    await expect(field("HEX")).toHaveValue("#567890");
    const bed = p.locator("svg.plan g").filter({ hasText: "Queen bed" });
    const box = (await bed.boundingBox())!;
    const original = await bed.getAttribute("transform");
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2, {
      steps: 4,
    });
    await p.mouse.up();
    await expect(bed).not.toHaveAttribute("transform", original!);
    await btn("Undo").click();
    await expect(bed).toHaveAttribute("transform", original!);
    await btn("Lock Queen bed").click();
    await btn("Arrange my room").click();
    await btn("Productivity").click();
    await field("View").selectOption("Plan");
    await expect(bed).toHaveAttribute("transform", original!);
    await btn("Assets").click();
    await btn("+ Lamp").first().click();
    await expect(field("Width")).toHaveValue("0.27");
    await expect(field("Yaw °")).toHaveValue("41");
    await expect(
      p.getByRole("combobox", { name: "Finish", exact: true }),
    ).toHaveValue("Walnut");
  } finally {
    await p.request.delete("/api/studio/assets/" + id);
  }
});
