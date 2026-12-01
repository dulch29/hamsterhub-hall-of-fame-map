import { MASCOT_POSES, type MascotPose } from "../ui/mascotSprites.js";

export type MascotEventKey =
  | "intro"
  | "hover"
  | "drag"
  | "province"
  | "provinceEmpty"
  | "viewAll"
  | "student"
  | "studentCompetition"
  | "studentNoWork"
  | "presentation";

export type MascotPoseChoice = MascotPose | "auto";

export type MascotScriptEntry = {
  text: string;
  pose: MascotPoseChoice;
};

export type MascotScript = {
  version: 1;
  events: Record<MascotEventKey, MascotScriptEntry>;
};

export type MascotEventMeta = {
  key: MascotEventKey;
  label: string;
  description: string;
  variables: readonly string[];
  textAllowed: boolean;
};

export const MASCOT_TEXT_MAX_LENGTH = 240;

export const MASCOT_EVENTS: readonly MascotEventMeta[] = [
  {
    key: "intro",
    label: "ทักทายตอนเปิดเว็บ",
    description: "แสดงข้อความทักทายครั้งแรกเมื่อเปิดหน้าแผนที่",
    variables: [],
    textAllowed: true,
  },
  {
    key: "hover",
    label: "ตอนเอาเมาส์ชี้",
    description: "เมื่อเลื่อนเมาส์มาชี้ที่ตัว Hamster (เว้นว่างไว้เพื่อแสดงจุด ...)",
    variables: [],
    textAllowed: true,
  },
  {
    key: "drag",
    label: "ตอนลากตัว Hamster",
    description: "ท่าทางขณะที่ผู้ใช้กดลากตัว Hamster บนหน้าจอ",
    variables: [],
    textAllowed: false,
  },
  {
    key: "province",
    label: "เลือกจังหวัด",
    description: "เมื่อกดเลือกจังหวัดที่มีน้องได้รับรางวัล",
    variables: ["province", "count"],
    textAllowed: true,
  },
  {
    key: "provinceEmpty",
    label: "จังหวัดที่ยังไม่มีข้อมูล",
    description: "เมื่อกดเลือกจังหวัดที่ยังไม่มีรายชื่อผู้ได้รับรางวัล",
    variables: ["province"],
    textAllowed: true,
  },
  {
    key: "viewAll",
    label: "ดูรายชื่อทั้งหมด",
    description: "เมื่อกดปุ่มดูรายชื่อน้องทั้งหมดในจังหวัด",
    variables: ["province", "count"],
    textAllowed: true,
  },
  {
    key: "student",
    label: "เปิดการ์ดน้อง (มีผลงาน)",
    description: "เมื่อเปิดดูโปรไฟล์น้องที่มีชื่อผลงานแสดงอยู่",
    variables: ["name", "project", "province"],
    textAllowed: true,
  },
  {
    key: "studentCompetition",
    label: "เปิดการ์ดน้อง (มีแต่รายการแข่ง)",
    description: "เมื่อเปิดดูโปรไฟล์น้องที่มีชื่อรายการแข่งขันแต่ยังไม่มีชื่อผลงาน",
    variables: ["name", "competition", "province"],
    textAllowed: true,
  },
  {
    key: "studentNoWork",
    label: "เปิดการ์ดน้อง (ยังไม่มีผลงาน)",
    description: "เมื่อเปิดดูโปรไฟล์น้องที่ยังไม่มีข้อมูลผลงานหรือรายการแข่ง",
    variables: ["name", "province"],
    textAllowed: true,
  },
  {
    key: "presentation",
    label: "เปิดดูผลงาน",
    description: "เมื่อเปิดหน้าดูสไลด์หรือไฟล์ PDF ผลงานของน้อง",
    variables: ["name", "project", "competition"],
    textAllowed: true,
  },
];

export const DEFAULT_MASCOT_SCRIPT: MascotScript = {
  version: 1,
  events: {
    intro: {
      text: "หวัดดี! **ฉันคือ Hamster Guide**\nถามหาผลงานได้เลยนะ",
      pose: "auto",
    },
    hover: {
      text: "",
      pose: "auto",
    },
    drag: {
      text: "",
      pose: "auto",
    },
    province: {
      text: "{province} มีน้องที่ได้รับรางวัลถึง {count} คนเลยนะ!\nเลือกคนที่สนใจได้เลย",
      pose: "auto",
    },
    provinceEmpty: {
      text: "{province} ยังไม่มีข้อมูลผู้ได้รับรางวัล",
      pose: "auto",
    },
    viewAll: {
      text: "เลือกคนที่สนใจได้เลย",
      pose: "auto",
    },
    student: {
      text: 'นี่คือ {name}! เจ้าของผลงาน "{project}"',
      pose: "auto",
    },
    studentCompetition: {
      text: "นี่คือ {name}! จากรายการ {competition}",
      pose: "auto",
    },
    studentNoWork: {
      text: "นี่คือ {name}! เลือกดูผลงานได้เลย",
      pose: "auto",
    },
    presentation: {
      text: "เลื่อนดูสไลด์หรือเปิด PDF ได้เลย",
      pose: "auto",
    },
  },
};

const VALID_POSES = new Set<string>(["auto", ...MASCOT_POSES]);
const META_BY_KEY = new Map<MascotEventKey, MascotEventMeta>(
  MASCOT_EVENTS.map((meta) => [meta.key, meta]),
);

function cloneDefaultScript(): MascotScript {
  const events = {} as Record<MascotEventKey, MascotScriptEntry>;
  for (const meta of MASCOT_EVENTS) {
    events[meta.key] = { ...DEFAULT_MASCOT_SCRIPT.events[meta.key] };
  }
  return { version: 1, events };
}

function sanitizeText(raw: string): string {
  // Normalize CRLF/CR to LF and strip ASCII control chars (0x00-0x1F, 0x7F) except \n (0x0A).
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\x00-\x09\x0B-\x1F\x7F]/g, "")
    .trim();
}

export function normalizeMascotScript(input: unknown): {
  script: MascotScript;
  errors: string[];
} {
  const script = cloneDefaultScript();
  const errors: string[] = [];

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { script, errors };
  }

  const root = input as Record<string, unknown>;
  const rawEvents =
    root.events && typeof root.events === "object" && !Array.isArray(root.events)
      ? (root.events as Record<string, unknown>)
      : null;

  if (!rawEvents) {
    return { script, errors };
  }

  for (const meta of MASCOT_EVENTS) {
    const key = meta.key;
    const rawEntry = rawEvents[key];
    if (!rawEntry || typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
      continue;
    }

    const entryObj = rawEntry as Record<string, unknown>;
    const def = DEFAULT_MASCOT_SCRIPT.events[key];

    let text = def.text;
    if (!meta.textAllowed) {
      text = "";
    } else if (entryObj.text !== undefined) {
      if (typeof entryObj.text !== "string") {
        errors.push(`${key}: text must be a string`);
      } else {
        const cleaned = sanitizeText(entryObj.text);
        if (cleaned.length > MASCOT_TEXT_MAX_LENGTH) {
          errors.push(`${key}: text exceeds ${MASCOT_TEXT_MAX_LENGTH} characters`);
          text = cleaned.slice(0, MASCOT_TEXT_MAX_LENGTH);
        } else {
          text = cleaned;
        }
      }
    }

    let pose: MascotPoseChoice = def.pose;
    if (entryObj.pose !== undefined) {
      if (typeof entryObj.pose === "string" && VALID_POSES.has(entryObj.pose)) {
        pose = entryObj.pose as MascotPoseChoice;
      } else {
        errors.push(`${key}: invalid pose`);
      }
    }

    script.events[key] = { text, pose };
  }

  return { script, errors };
}

export function renderMascotText(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) =>
    Object.hasOwn(vars, name) ? String(vars[name]) : match,
  );
}

export type EmphasisSegment = {
  text: string;
  strong: boolean;
};

export function splitEmphasis(text: string): EmphasisSegment[] {
  if (!text.includes("**")) {
    return text ? [{ text, strong: false }] : [];
  }

  const segments: EmphasisSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const openIdx = text.indexOf("**", cursor);
    if (openIdx === -1) {
      segments.push({ text: text.slice(cursor), strong: false });
      break;
    }
    const closeIdx = text.indexOf("**", openIdx + 2);
    if (closeIdx === -1) {
      // Unbalanced marker: treat remainder as literal text.
      segments.push({ text: text.slice(cursor), strong: false });
      break;
    }
    if (openIdx > cursor) {
      segments.push({ text: text.slice(cursor, openIdx), strong: false });
    }
    const inner = text.slice(openIdx + 2, closeIdx);
    if (inner.length > 0) {
      segments.push({ text: inner, strong: true });
    } else {
      segments.push({ text: "****", strong: false });
    }
    cursor = closeIdx + 2;
  }

  return segments;
}

export function stripEmphasis(text: string): string {
  return splitEmphasis(text)
    .map((part) => part.text)
    .join("");
}

export function getMascotEventMeta(key: MascotEventKey): MascotEventMeta | undefined {
  return META_BY_KEY.get(key);
}
