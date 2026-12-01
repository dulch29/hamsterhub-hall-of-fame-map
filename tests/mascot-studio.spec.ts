import { expect, test } from "@playwright/test";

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

test("Hamster Studio renders cleanly at 390px mobile viewport without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?studio=mascot");
  await expect(page.getByRole("heading", { name: "Hamster Studio" })).toBeVisible();
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(390);
});
