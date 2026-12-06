import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = process.env.PLAYWRIGHT_SCREENSHOT_DIR?.trim() || "";

test("Hamster Studio previews text + pose, applies draft on map, and disables save when 503", async ({ page, context }) => {
  test.setTimeout(60000);
  await context.route("**/api/hall-of-fame", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":{"code":"NOT_CONFIGURED"}}',
    }),
  );
  await page.setViewportSize({ width: 1440, height: 844 });
  await page.goto("/?studio=mascot");

  await expect(page.getByRole("heading", { name: "Hamster Studio" })).toBeVisible();

  // When server env is not configured (503), notice shows and Save is disabled.
  await expect(page.getByText("ยังไม่ได้ตั้งค่าการบันทึก — ใช้ปุ่มดาวน์โหลด JSON แทน")).toBeVisible();
  await expect(page.getByRole("button", { name: "บันทึกขึ้นเว็บ" })).toBeDisabled();

  // Select intro event.
  const introNav = page.getByRole("button", { name: /ทักทายตอนเปิดเว็บ/ });
  await introNav.click();
  await expect(introNav).toHaveAttribute("aria-current", "true");

  // Edit intro text and pick pose "jump".
  const textarea = page.getByLabel("ข้อความ", { exact: true });
  await textarea.fill("ทดสอบ Studio");
  await page.locator("label.studio__pose-option", { hasText: "กระโดด" }).click();

  await expect(page.getByLabel("ตัวอย่างกล่องข้อความ")).toContainText("ทดสอบ Studio");
  await expect(page.locator(".studio__sprite")).toHaveAttribute("src", /explainer-jump\.png$/);

  // Also edit viewAll event text + pose "cry" to verify stage caption and pose override on map.
  await page.getByRole("button", { name: /ดูรายชื่อทั้งหมด/ }).click();
  await textarea.fill("ข้อความทดสอบรายชื่อ");
  await page.locator("label.studio__pose-option", { hasText: "ร้องไห้" }).click();
  await expect(page.locator(".studio__sprite")).toHaveAttribute("src", /explainer-cry\.png$/);

  // Open draft on the real map via "ทดลองบนแผนที่จริง".
  const [draftPage] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("button", { name: "ทดลองบนแผนที่จริง" }).click(),
  ]);

  await draftPage.waitForLoadState("domcontentloaded");
  await expect(draftPage).toHaveURL(/\?mascotDraft=1/);
  await expect(draftPage.locator(".guide-intro-bubble")).toBeVisible({ timeout: 5000 });
  await expect(draftPage.locator(".guide-intro-bubble")).toContainText("ทดสอบ Studio");
  await expect(draftPage.locator(".guide-launcher")).toHaveAttribute("data-pose", "jump");

  // Click Bangkok (1) (default demo fixture) to verify stage caption + pose override.
  await draftPage.getByRole("button", { name: "Bangkok (1)", exact: true }).click();
  await expect(draftPage.locator(".province-recipients")).toBeVisible();
  await expect(draftPage.locator(".explainer")).toHaveAttribute("data-visible", "true");
  await expect(draftPage.locator(".explainer__caption")).toBeVisible();
  await expect(draftPage.locator(".explainer__caption")).toContainText("ข้อความทดสอบรายชื่อ");
  await expect(draftPage.locator(".explainer")).toHaveAttribute("data-pose", "cry");
  const explainerBox = await draftPage.locator(".explainer").boundingBox();
  const captionBox = await draftPage.locator(".explainer__caption").boundingBox();
  expect(explainerBox).not.toBeNull();
  expect(captionBox).not.toBeNull();
  expect(captionBox!.x + captionBox!.width).toBeGreaterThan(explainerBox!.x);
  expect(captionBox!.x).toBeLessThan(explainerBox!.x + explainerBox!.width);

  // Click first student to verify student-stage caption is visible.
  await draftPage.locator(".province-recipient").first().click();
  await expect(draftPage.locator(".explainer__caption")).toBeVisible();
  await expect(draftPage.locator(".explainer__caption")).toContainText("Mali");
  await draftPage.close();
});

test("Promo Events CRUD, Category, multi-messages, Expiration, and Dual-Box Link Card on map", async ({ page, context }) => {
  test.setTimeout(60000);
  await context.route("**/api/hall-of-fame", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":{"code":"NOT_CONFIGURED"}}',
    }),
  );
  await page.setViewportSize({ width: 1440, height: 844 });
  await page.goto("/?studio=mascot");

  // Switch to Promo Events tab and expire the starter AI Kickstarter Camp 3 event first.
  await page.getByRole("tab", { name: /ช่วงขายของ/ }).click();
  await page.getByRole("button", { name: /AI Kickstarter Camp 3/ }).click();
  await page.getByLabel("วันเวลาหมดอายุ (Expired)").fill("2020-01-01T00:00");
  await expect(page.locator(".studio__editor").getByText("หมดอายุแล้ว", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /ล้างที่หมดอายุ \(1\)/ })).toBeVisible();

  // Add a brand-new Promo Event.
  await page.getByRole("button", { name: "+ เพิ่ม Event ใหม่" }).click();
  await page.getByLabel("ชื่อคอร์ส / Event").fill("AI Builder Pro");
  await page.locator(".studio__editor .studio__chip", { hasText: "คอร์สเรียน" }).click();
  await page.getByLabel("ข้อความพูดแบบที่ 1").fill("เห้ย นายรู้ไหมว่า **Hamster Hub** มีคอร์สใหม่ด้วยนะ!");
  await page.getByRole("button", { name: "+ เพิ่มข้อความ" }).click();
  await page.getByLabel("ข้อความพูดแบบที่ 2").fill("เรียนสดทำโปรเจกต์จริง!");
  await page.getByLabel("ข้อความปุ่มบน Link Card").fill("สมัครเรียนเลย");
  await page.getByLabel("ลิงก์คอร์ส / ค่าย (https://...)").fill("https://www.hamsterhub.co/ai-builder-pro");
  await page.locator(".studio__editor .studio__chip", { hasText: "+7 วัน" }).click();

  // Preview in Studio shows Dual Box (Text + Link Card).
  await expect(page.getByLabel("ตัวอย่างกล่องขายของ")).toContainText("AI Builder Pro");
  await expect(page.getByLabel("ตัวอย่างกล่องขายของ")).toContainText("สมัครเรียนเลย");

  // Open on the real map via "ทดลองบนแผนที่จริง" -> ?mascotDraft=1&promoNow=1.
  const [mapPage] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("button", { name: "ทดลองบนแผนที่จริง" }).click(),
  ]);
  await mapPage.setViewportSize({ width: 1440, height: 844 });
  await mapPage.waitForLoadState("domcontentloaded");
  await expect(mapPage).toHaveURL(/mascotDraft=1&promoNow=1/);

  // Expired starter event must be skipped; active "AI Builder Pro" Dual Boxes must appear.
  const textBox = mapPage.locator(".guide-promo__text-box");
  const linkCard = mapPage.locator(".guide-promo__link-card");
  await expect(textBox).toBeVisible({ timeout: 5000 });
  await expect(linkCard).toBeVisible();
  await expect(textBox).toContainText("Hamster Hub");
  await expect(linkCard).toContainText("คอร์สเรียน");
  await expect(linkCard).toContainText("AI Builder Pro");

  const cardLink = mapPage.locator(".guide-promo__card-link");
  await expect(cardLink).toHaveAttribute("href", "https://www.hamsterhub.co/ai-builder-pro");
  await expect(cardLink).toHaveAttribute("target", "_blank");

  if (SCREENSHOT_DIR) {
    await mapPage.screenshot({ path: `${SCREENSHOT_DIR}/promo-desktop.png` });
  }

  // Dismiss via × button hides the promo immediately.
  await mapPage.getByRole("button", { name: "ปิดประกาศ" }).click();
  await expect(mapPage.locator(".guide-promo")).toHaveCount(0);
  await mapPage.close();

  // Verify bulk clear expired events button works cleanly.
  await page.getByRole("button", { name: /ล้างที่หมดอายุ \(1\)/ }).click();
  await expect(page.getByRole("button", { name: /AI Kickstarter Camp 3/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /AI Builder Pro/ })).toBeVisible();
});

test("Responsive inspection across Desktop, Tablet, Mobile portrait (390/320), and Mobile landscape (667x375)", async ({ page, context }) => {
  test.setTimeout(90000);
  await context.route("**/api/hall-of-fame", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":{"code":"NOT_CONFIGURED"}}',
    }),
  );

  const viewports = [
    { name: "desktop-1440", width: 1440, height: 844 },
    { name: "tablet-768", width: 768, height: 1024 },
    { name: "mobile-390", width: 390, height: 844 },
    { name: "mobile-320", width: 320, height: 568 },
    { name: "landscape-667", width: 667, height: 375 },
  ] as const;

  // 1) Inspect Hamster Studio with Promo Editor open across all 5 viewports.
  await page.setViewportSize({ width: 1440, height: 844 });
  await page.goto("/?studio=mascot");
  await expect(page.getByRole("heading", { name: "Hamster Studio" })).toBeVisible();
  await page.getByRole("tab", { name: /ช่วงขายของ/ }).click();
  await page.getByRole("button", { name: /AI Kickstarter Camp 3/ }).click();
  await expect(page.getByLabel("ชื่อคอร์ส / Event")).toBeVisible();

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `Studio horizontal overflow at ${vp.name}`).toBeLessThanOrEqual(vp.width);

    if (SCREENSHOT_DIR && vp.name === "desktop-1440") {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/studio-desktop-after.png`, fullPage: true });
    } else if (SCREENSHOT_DIR && vp.name === "mobile-390") {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/studio-mobile-after.png` });
    }
  }

  // 2) Inspect Map with active Dual-Box Promo across all 5 viewports.
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/?promoNow=1");
    const textBox = page.locator(".guide-promo__text-box");
    const linkCard = page.locator(".guide-promo__link-card");
    await expect(textBox).toBeVisible({ timeout: 5000 });
    await expect(linkCard).toBeVisible();

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `Map horizontal overflow at ${vp.name}`).toBeLessThanOrEqual(vp.width);

    const tBox = await textBox.boundingBox();
    const cBox = await linkCard.boundingBox();
    expect(tBox, `Text box missing at ${vp.name}`).not.toBeNull();
    expect(cBox, `Link card missing at ${vp.name}`).not.toBeNull();

    // Non-overlapping vertical stack: text box sits cleanly above link card.
    expect(tBox!.y + tBox!.height, `Boxes overlap at ${vp.name}`).toBeLessThanOrEqual(cBox!.y + 1);

    // Strictly inside viewport bounds.
    expect(tBox!.x, `Text box left clip at ${vp.name}`).toBeGreaterThanOrEqual(0);
    expect(tBox!.y, `Text box top clip at ${vp.name}`).toBeGreaterThanOrEqual(0);
    expect(tBox!.x + tBox!.width, `Text box right clip at ${vp.name}`).toBeLessThanOrEqual(vp.width + 1);
    expect(cBox!.x, `Card left clip at ${vp.name}`).toBeGreaterThanOrEqual(0);
    expect(cBox!.x + cBox!.width, `Card right clip at ${vp.name}`).toBeLessThanOrEqual(vp.width + 1);
    expect(cBox!.y + cBox!.height, `Card bottom clip at ${vp.name}`).toBeLessThanOrEqual(vp.height + 1);

    if (SCREENSHOT_DIR && vp.name === "mobile-390") {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/promo-mobile-390.png` });
    } else if (SCREENSHOT_DIR && vp.name === "landscape-667") {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/promo-landscape-667.png` });
    }
  }
});
