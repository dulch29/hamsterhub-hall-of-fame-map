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
  cameraMode: "follow",
  focusZoom: 3.3,
  secretHint: "แถบภาคใต้ → กรุงเทพฯ · รถขับเที่ยวสีแดงปริศนา",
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
  cameraMode: "focus",
  focusZoom: 3.2,
  secretHint: "นครศรีธรรมราช · เกมเมอร์ Roblox กำลังอินสุดขีด",
  spawnReaction: {
    text: "เฮ้ย! นั่นใครมานั่งเล่นเกมอย่างเมามันส์ที่นครศรีฯ น่ะ?!",
    durationMs: 3800,
    behavior: "watch",
  },
};

export const RE_SLASH_EVENT_DESCRIPTOR: MapEventDescriptor = {
  id: "re-slash-katana",
  title: "Re//Slash",
  badge: "สมุทรปราการ · Asian Game Talent",
  ariaLabel: "Re//Slash — ดาบคาตานะฟันสไลม์คอมโบที่สมุทรปราการ กดเพื่อให้น้องแฮมสเตอร์แนะนำ",
  provinceCode: "TH-11",
  projectTitleHint: "Re//Slash",
  externalUrl: "https://youtu.be/LhUO186ZWG8",
  externalLabel: "ดูคลิป YouTube",
  mapPinLabel: "ดูหมุด Re//Slash",
  videoUrl: "/projects/re-slash/video.mp4",
  videoPosterUrl: "/projects/re-slash/poster.jpg",
  dialogue:
    "อู้หู!! นั่นมัน Re//Slash ของน้องดินสอจากสมุทรปราการ! เกมอินดี้ Hack and Slash คอมโบฟันดาบสุดมันส์ที่ไปโชว์ในงาน Asian Game Talent Showcase 2026 ด้วยนะ!",
  highlights: ["Re//Slash", "Asian Game Talent Showcase 2026"],
  pose: "point",
  soundKind: "katana-slash",
  cameraMode: "focus",
  focusZoom: 3.2,
  secretHint: "สมุทรปราการ · คาตานะฟันมอนสเตอร์คอมโบรัวๆ",
  spawnReaction: {
    text: "อู้หู!! ดาบคาตานะฟันสไลม์คอมโบอย่างไวที่สมุทรปราการน่ะ?!",
    durationMs: 3800,
    behavior: "watch",
  },
};

export const PROJECT_NONE_X_EVENT_DESCRIPTOR: MapEventDescriptor = {
  id: "project-none-x",
  title: "PROJECT NONE X",
  badge: "สุพรรณบุรี · IoTE KMITL 2026",
  ariaLabel: "PROJECT NONE X — สนามรบมินิ RTS บน Roblox ของน้องโกเท็นที่สุพรรณบุรี กดเพื่อให้น้องแฮมสเตอร์แนะนำ",
  provinceCode: "TH-72",
  projectTitleHint: "PROJECT NONE X",
  externalUrl: "https://drive.google.com/file/d/1E7ZXnVFuVBDC7QA0rNMAPhl8rUL1xpEF/view?usp=sharing",
  externalLabel: "ดูคลิปตัวอย่าง",
  mapPinLabel: "ดูหมุด PROJECT NONE X",
  videoUrl: "/projects/project-none-x/video.mp4",
  videoPosterUrl:
    "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/69b971cd27fd161693d778f5/2026-12-05/cover-ChatGPT_Image_5_.._2569_22_33_32_transformed-ad882f987129f9d7.png",
  dialogue:
    "ว้าว!! นั่นมัน PROJECT NONE X ของน้องโกเท็นจากสุพรรณบุรี! เกมวางแผน RTS บน Roblox สไตล์ Clash Royale ปล่อยยูนิตพลังฟิสิกส์ถล่มป้อมกลาง ที่ได้ไปโชว์ในงาน IoTE KMITL 2026 ด้วยนะ!",
  highlights: ["PROJECT NONE X", "IoTE KMITL 2026"],
  pose: "point",
  soundKind: "rts-cannon",
  cameraMode: "focus",
  focusZoom: 3.1,
  secretHint: "สุพรรณบุรี · สนามรบมินิ RTS กับควายธนู",
  spawnReaction: {
    text: "เฮ้ย!! ควายธนูชาร์จพลังพุ่งถล่มป้อมที่สุพรรณบุรีเลย!!",
    durationMs: 3800,
    behavior: "watch",
  },
};

export const ESCAPE_ROLLING_EVENT_DESCRIPTOR: MapEventDescriptor = {
  id: "escape-rolling",
  title: "Escape Rolling",
  badge: "กรุงเทพฯ · ชนะเลิศ GameJamX",
  ariaLabel: "Escape Rolling — ลูกชิ้นกระโดดหนีในหม้อสุกี้เดือดของน้องเป๊ป กดเพื่อให้น้องแฮมสเตอร์แนะนำ",
  provinceCode: "TH-10",
  projectTitleHint: "Escape Rolling",
  externalUrl: "https://www.hamsterhub.co/nest/p/escape-rolling-fd6f2396",
  externalLabel: "ดูผลงานบน Hamster Nest",
  mapPinLabel: "ดูหมุด Escape Rolling",
  videoUrl:
    "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6595630d26083d766c3c2497/2026-11-27/video-escape-rolling-under20MB-80ed1d26d2c13741.mp4",
  videoPosterUrl:
    "https://pub-1edf364a5206483081ad6407a8739e13.r2.dev/profile-projects/member/6595630d26083d766c3c2497/2026-11-27/cover-fp_i6P-792e9a99cda151d2.png",
  dialogue:
    "โอ้โห!! นั่นมัน Escape Rolling ของน้องเป๊ปจากกรุงเทพฯ! เกม Platformer สุดปั่นที่ให้เราเป็นลูกชิ้นกระโดดหลบผักหนีออกจากหม้อสุกี้เดือด ทำใน 48 ชม. ธีม 'ร้อน' จนคว้ารางวัลชนะเลิศ HamsterHub GameJamX เลยนะ!",
  highlights: ["Escape Rolling", "HamsterHub GameJamX"],
  pose: "point",
  soundKind: "hotpot-boing",
  cameraMode: "focus",
  focusZoom: 3.2,
  secretHint: "แถบกรุงเทพฯ · หม้อสุกี้เดือดๆ มีอะไรกระโดดอยู่",
  spawnReaction: {
    text: "ร้อนๆ!! ลูกชิ้นกำลังกระโดดหนีออกจากหม้อสุกี้ที่กรุงเทพฯ!!",
    durationMs: 3800,
    behavior: "watch",
  },
};

export const MAP_EVENTS: readonly MapEventDescriptor[] = [
  TRIPORA_EVENT_DESCRIPTOR,
  THE_LAST_HOST_EVENT_DESCRIPTOR,
  RE_SLASH_EVENT_DESCRIPTOR,
  PROJECT_NONE_X_EVENT_DESCRIPTOR,
  ESCAPE_ROLLING_EVENT_DESCRIPTOR,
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
  const compactHint = hint.replace(/\s+/g, "");
  const matchesHint = (title: string) => {
    const lower = title.toLowerCase();
    return lower.includes(hint) || lower.replace(/\s+/g, "").includes(compactHint);
  };
  if (hint) {
    for (const group of groups) {
      for (const { kid } of provinceRecipients(group)) {
        for (const entry of studentCompetitions(group, kid.id)) {
          const project = entry.project;
          if (project && matchesHint(project.title)) {
            const candidate: GuideTarget = {
              kind: "project",
              id: project.id,
              label: project.title,
            };
            if (guideNavigation(candidate, groups, dataset)) return candidate;
          }
        }
        for (const project of kid.projects) {
          if (matchesHint(project.title)) {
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
