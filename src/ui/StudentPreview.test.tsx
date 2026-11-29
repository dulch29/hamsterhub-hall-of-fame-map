import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createDiscoveryDemo } from "../mock/discovery";
import { studentCompetitions } from "../data/studentCompetitions";
import { StudentPreview } from "./StudentPreview";
import { AwardDiscovery } from "./AwardDiscovery";
import { resolveEntryThumbnail } from "./CompetitionContent";

function preview(index = 0, competitionId?: string, unsafe = false) {
  const { kids, groups } = createDiscoveryDemo();
  const kid = kids[index]!;
  if (unsafe) kid.profileUrl = "javascript:void(0)";
  const group = groups.find((entry) => entry.province === kid.province)!;
  return renderToStaticMarkup(createElement(StudentPreview, { kid, award: group.awards[0]!,
    competitions: studentCompetitions(group, kid.id), competitionId, onCompetition() {}, onBack() {} }));
}

test("student entry lists every competition before fetching any project presentation", () => {
  const html = preview();
  assert.match(html, /data-stage="student"/);
  assert.equal(html.includes('data-portrait-on-map="true"'), false);
  for (const title of ["Creative Coding Award", "Young Makers Challenge", "Digital Explorers Competition"]) assert.ok(html.includes(title));
  assert.equal(html.includes('src="/demo/project-1.svg"'), false);
  assert.equal(html.includes("maze-notes.pdf"), false);
  assert.match(html, /student-profile-link/);
  assert.equal(html.includes("student-project-link"), false);
  const { kids, groups } = createDiscoveryDemo();
  const kid = { ...kids[0]!, nickname: "เตอร์" };
  const group = groups.find((entry) => entry.province === kid.province)!;
  const nickHtml = renderToStaticMarkup(createElement(StudentPreview, {
    kid, award: group.awards[0]!, competitions: studentCompetitions(group, kid.id), onCompetition() {}, onBack() {},
  }));
  assert.match(nickHtml, /<span>ดูโปรไฟล์ เตอร์<\/span>/);
});

test("competition detail renders its own project, footer PDF action, and keeps portrait on card", () => {
  const html = preview(0, "creative");
  assert.match(html, /data-stage="competition"/);
  assert.equal(html.includes('data-portrait-on-map="true"'), false);
  assert.equal(html.includes('class="student-preview__identity" aria-hidden="true"'), false);
  assert.match(html, /class="student-preview__identity"/);
  assert.match(html, /data-expanded="false"/);
  assert.equal(html.includes("presentation-instructions"), false);
  assert.match(html, /Hamster Maze/);
  assert.match(html, /alt="Hamster Maze: ภาพรวมเขาวงกต"/);
  assert.ok(html.includes("สไลด์ 1 / 2"));
  const headingEnd = html.indexOf('</header>');
  const galleryStart = html.indexOf('class="presentation-gallery"');
  const pdfIndex = html.indexOf('class="student-preview__document"');
  assert.ok(pdfIndex > 0 && pdfIndex < headingEnd && headingEnd < galleryStart);
  assert.equal(html.includes("student-profile-link"), false);
  assert.match(html, /<button type="button" class="student-project-link" disabled=""/);
  assert.match(html, /ดูโปรเจกต์เต็ม/);
  assert.match(html, /Full PDF/);
  assert.match(html, /href="\/demo\/maze-notes.pdf" target="_blank" rel="noopener noreferrer"/);
  assert.equal(html.includes('src="/demo/maze-route.svg"'), false);
  assert.match(preview(0, "maker"), /Maze Builder Journal/);
});

test("missing links and PDF-only competitions remain usable without featured-project fallback", () => {
  const missing = preview(0, "explorer");
  assert.match(missing, /ยังไม่ได้เชื่อมผลงานกับการแข่งขันนี้/);
  assert.match(missing, /ยังไม่มีสไลด์ภาพ/);
  assert.equal(missing.includes("student-project-link"), false);
  const presentationHtml = missing.slice(missing.indexOf('class="competition-presentation"'));
  assert.equal(presentationHtml.includes("Hamster Maze"), false);
  const pdfOnly = preview(1, "ocean");
  assert.match(pdfOnly, /Full PDF/);
  assert.match(pdfOnly, /ยังไม่ได้เชื่อมผลงานกับการแข่งขันนี้/);
  assert.equal(pdfOnly.includes("student-project-link"), false);
  assert.equal(pdfOnly.includes('aria-label="สไลด์ถัดไป"'), false);
  assert.equal(preview(1, "explorer").includes('aria-label="สไลด์ถัดไป"'), false);
});

test("unsafe destinations do not become links", () => {
  const studentHtml = preview(2, undefined, true);
  assert.equal(studentHtml.includes("javascript:"), false);
  assert.equal(studentHtml.includes("<a "), false);
  assert.match(studentHtml, /ยังไม่มีลิงก์โปรไฟล์ที่ใช้งานได้/);
  const competitionHtml = preview(2, "ocean", true);
  assert.equal(competitionHtml.includes("javascript:"), false);
  assert.equal(competitionHtml.includes("<a "), false);
});

test("portrait bubbles retain nickname, full accessible identity and deduplicated province membership", () => {
  const { groups } = createDiscoveryDemo(true);
  const group = groups[0]!;
  group.awards[0]!.recipients[0]!.nickname = "Example";
  const html = renderToStaticMarkup(createElement(AwardDiscovery, {
    group, studentId: null, showAll: false, anchor: null, previewSource: null,
    previewClosing: false, previewAnimate: false, closing: false, onClosed() {},
    onPreviewClosed() {}, onStudent() {}, onShowAll() {}, onBack() {}, onClose() {},
  }));
  assert.match(html, /recipient-bubble__name">Example<\/span>/);
  assert.match(html, /aria-label="ดูการแข่งขันของ Mock Mali"/);
  assert.equal((html.match(/data-recipient-id=/g) ?? []).length, 4);
  assert.equal(html.includes("hidden-recipient"), false);
  assert.match(html, /ดูผู้ได้รับรางวัลทั้งหมด 8 คน/);
});

test("competition presentation renders video elements for video slides", () => {
  const { kids, groups } = createDiscoveryDemo();
  const kid = kids[0]!;
  const group = groups.find((entry) => entry.province === kid.province)!;
  const competitions = studentCompetitions(group, kid.id);
  // Add a video slide to the competition
  competitions[0]!.slides = [{
    url: "/projects/potato-game/video.mp4",
    alt: "PotatoGame video",
    type: "video",
    poster: "/projects/potato-game/poster.jpg",
  }];

  const html = renderToStaticMarkup(createElement(StudentPreview, {
    kid,
    award: group.awards[0]!,
    competitions,
    competitionId: competitions[0]!.award.id,
    onCompetition() {},
    onBack() {},
  }));

  assert.match(html, /<video/);
  assert.match(html, /src="\/projects\/potato-game\/video\.mp4"/);
  assert.match(html, /poster="\/projects\/potato-game\/poster\.jpg"/);
  assert.match(html, /controls/);
  assert.match(html, /playsinline/i);
});

test("resolveEntryThumbnail prefers project thumbnail, falls back to poster or image slide, and rejects unsafe URLs", () => {
  const { kids, groups } = createDiscoveryDemo();
  const kid = kids[0]!;
  const group = groups.find((entry) => entry.province === kid.province)!;
  const base = studentCompetitions(group, kid.id)[0]!;

  assert.equal(resolveEntryThumbnail(base), base.project!.thumbnailUrl);

  const posterFallback = {
    ...base,
    project: { ...base.project!, thumbnailUrl: null },
    slides: [{ url: "/projects/tripora/video.mp4", alt: "video", type: "video" as const, poster: "/projects/tripora/poster.jpg" }],
  };
  assert.equal(resolveEntryThumbnail(posterFallback), "/projects/tripora/poster.jpg");

  const imageFallback = {
    ...base,
    project: { ...base.project!, thumbnailUrl: null },
    slides: [
      { url: "/projects/tripora/video.mp4", alt: "video", type: "video" as const },
      { url: "/projects/overblend/slide-1.jpg", alt: "slide", type: "image" as const },
    ],
  };
  assert.equal(resolveEntryThumbnail(imageFallback), "/projects/overblend/slide-1.jpg");

  const unsafe = {
    ...base,
    project: { ...base.project!, thumbnailUrl: "javascript:alert(1)" },
    slides: [{ url: "javascript:alert(2)", alt: "bad", type: "image" as const }],
  };
  assert.equal(resolveEntryThumbnail(unsafe), null);
});

test("video slide falls back to project thumbnailUrl as poster when slide.poster is omitted", () => {
  const { kids, groups } = createDiscoveryDemo();
  const kid = kids[0]!;
  const group = groups.find((entry) => entry.province === kid.province)!;
  const award = group.awards[0]!;
  const project = { ...kid.projects[0]!, thumbnailUrl: "/projects/tripora/poster.jpg" };
  const html = renderToStaticMarkup(createElement(StudentPreview, {
    kid,
    award,
    competitions: [{
      award,
      featured: true,
      priority: 0,
      project,
      slides: [{ url: "/projects/tripora/video.mp4", alt: "TripOra", type: "video" as const }],
      presentationUrl: null,
    }],
    competitionId: award.id,
    onCompetition() {},
    onBack() {},
  }));
  assert.match(html, /<video[^>]+poster="\/projects\/tripora\/poster\.jpg"/);
});

test("matched Hamster Nest project renders external link on full project button", () => {
  const { kids, groups } = createDiscoveryDemo();
  const kid = kids[0]!;
  const group = groups.find((entry) => entry.province === kid.province)!;
  const award = group.awards[0]!;
  const project = { ...kid.projects[0]!, title: "Look At The Sky" };
  const html = renderToStaticMarkup(createElement(StudentPreview, {
    kid,
    award,
    competitions: [{
      award,
      featured: true,
      priority: 0,
      project,
      slides: [],
      presentationUrl: null,
    }],
    competitionId: award.id,
    onCompetition() {},
    onBack() {},
  }));
  assert.match(html, /<a class="student-project-link" href="https:\/\/www\.hamsterhub\.co\/nest\/p\/look-at-the-sky" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /ดูโปรเจกต์เต็ม/);
});
