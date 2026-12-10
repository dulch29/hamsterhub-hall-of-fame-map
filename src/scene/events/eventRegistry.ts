import type { AwardGroup } from "../../data/demoAwards";
import { provinceRecipients } from "../../data/provinceRecipients";
import { studentCompetitions } from "../../data/studentCompetitions";
import type { GuideDataset, GuideTarget } from "../../guide/contract";
import { guideNavigation } from "../../guide/navigation";
import type { MapEventDescriptor, MapEventId } from "./types";

export const TRIPORA_EVENT_DESCRIPTOR: MapEventDescriptor = {
  id: "trip-ora-car",
  title: "TripOra",
  badge: "หาดใหญ่ → กรุงเทพฯ",
  ariaLabel: "TripOra — รถขับเที่ยวจากหาดใหญ่ไปกรุงเทพฯ กดเพื่อให้น้องแฮมสเตอร์แนะนำ",
  provinceCode: "TH-90",
  projectTitleHint: "TripOra",
  externalUrl: "https://tripo-ea356.web.app/home",
  externalLabel: "เปิดเว็บ TripOra",
  mapPinLabel: "ดูหมุด TripOra",
  dialogue:
    "โอ้! นั่นคือ TripOra นี่นา! แอปวางแผนเที่ยวแผนที่ 3 มิติของเด็ก ม.ปลายจากหาดใหญ่ จัดเส้นทางตามเวลา แวะเช็กอินสะสมรางวัล แถมรวมโปรกับแชต LINE ครบในแอปเดียว!",
  highlights: ["TripOra"],
  pose: "curious",
  soundKind: "car-horn",
  spawnReaction: {
    text: "เอ๊ะ! รถใครขับออกมาจากหาดใหญ่น่ะ?! ลองกดดูสิ!",
    durationMs: 3800,
    behavior: "chase",
  },
};

export const THE_LAST_HOST_EVENT_DESCRIPTOR: MapEventDescriptor = {
  id: "the-last-host-roblox",
  title: "The Last Host",
  badge: "นครศรีธรรมราช · NSC 2026",
  ariaLabel: "The Last Host — ตัวละคร Roblox กำลังเล่นเกมที่นครศรีธรรมราช กดเพื่อให้น้องแฮมสเตอร์แนะนำ",
  provinceCode: "TH-80",
  projectTitleHint: "The Last Host",
  externalUrl: "https://drive.google.com/drive/folders/1GcYZusfB18lE8TR9-q1YUmmGvv736OQt?usp=sharing",
  externalLabel: "เปิดโฟลเดอร์ผลงาน",
  mapPinLabel: "ดูหมุด The Last Host",
  videoUrl: "/projects/the-last-host/video.mp4",
  videoPosterUrl: "/projects/the-last-host/poster.jpg",
  dialogue:
    "อ่าห้า! นั่นมัน The Last Host นี่น่า! เกม Co-op Puzzle 2 คนบน Roblox ของน้องปัณณ์จากนครศรีธรรมราช ที่เข้ารอบชิง NSC 2026 เลยนะ!",
  highlights: ["The Last Host", "NSC 2026"],
  pose: "point",
  soundKind: "game-blip",
  spawnReaction: {
    text: "เฮ้ย! นั่นใครมานั่งเล่นเกมอย่างเมามันส์ที่นครศรีฯ น่ะ?!",
    durationMs: 3800,
    behavior: "watch",
  },
};

export const MAP_EVENTS: readonly MapEventDescriptor[] = [
  TRIPORA_EVENT_DESCRIPTOR,
  THE_LAST_HOST_EVENT_DESCRIPTOR,
];

export function getMapEventById(id: MapEventId | null | undefined): MapEventDescriptor | null {
  if (!id) return null;
  return MAP_EVENTS.find((event) => event.id === id) ?? null;
}

/**
 * Resolves the best in-map navigation target for a map event:
 * 1. An exact/substring matching project title (`projectTitleHint`) if present in the active dataset.
 * 2. Fallback to the event's origin province (`provinceCode`) if present in the active dataset.
 * 3. `null` if neither exists in the active dataset.
 */
export function resolveEventGuideTarget(
  event: MapEventDescriptor,
  groups: readonly AwardGroup[],
  dataset: GuideDataset,
): GuideTarget | null {
  const hint = event.projectTitleHint.trim().toLowerCase();
  if (hint) {
    for (const group of groups) {
      for (const { kid } of provinceRecipients(group)) {
        for (const entry of studentCompetitions(group, kid.id)) {
          const project = entry.project;
          if (project && project.title.toLowerCase().includes(hint)) {
            const candidate: GuideTarget = {
              kind: "project",
              id: project.id,
              label: project.title,
            };
            if (guideNavigation(candidate, groups, dataset)) return candidate;
          }
        }
        for (const project of kid.projects) {
          if (project.title.toLowerCase().includes(hint)) {
            const candidate: GuideTarget = {
              kind: "project",
              id: project.id,
              label: project.title,
            };
            if (guideNavigation(candidate, groups, dataset)) return candidate;
          }
        }
      }
    }
  }

  const provinceCandidate: GuideTarget = {
    kind: "province",
    id: event.provinceCode,
    label: event.title,
  };
  if (guideNavigation(provinceCandidate, groups, dataset)) {
    return provinceCandidate;
  }

  return null;
}
