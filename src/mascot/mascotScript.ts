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

export type MascotPromoOrder = "sequential" | "random";

export type MascotPromoMessage = {
  id: string;
  text: string;
  pose: MascotPoseChoice;
};

export type MascotPromoItem = {
  id: string;
  name: string;
  category: string;
  enabled: boolean;
  ctaLabel: string;
  linkUrl: string;
  expiresAt: string | null;
  pose: MascotPoseChoice;
  messageOrder: MascotPromoOrder;
  messages: MascotPromoMessage[];
};

export type MascotPromosConfig = {
  enabled: boolean;
  startAfterIntroSeconds: number;
  intervalSeconds: number;
  displaySeconds: number;
  order: MascotPromoOrder;
  items: MascotPromoItem[];
};

export type MascotScript = {
  version: 1;
  events: Record<MascotEventKey, MascotScriptEntry>;
  promos: MascotPromosConfig;
};

export type MascotEventMeta = {
  key: MascotEventKey;
  label: string;
  description: string;
  variables: readonly string[];
  textAllowed: boolean;
};

export const MASCOT_TEXT_MAX_LENGTH = 240;
export const MASCOT_PROMO_CATEGORY_PRESETS = [
  "ค่าย",
  "คอร์สเรียน",
  "การแข่งขัน",
  "กิจกรรม",
] as const;
export const MASCOT_PROMO_NAME_MAX_LENGTH = 80;
export const MASCOT_PROMO_CATEGORY_MAX_LENGTH = 32;
export const MASCOT_PROMO_CTA_MAX_LENGTH = 48;
export const MASCOT_PROMO_URL_MAX_LENGTH = 2048;
export const DEFAULT_PROMO_CTA_LABEL = "ดูรายละเอียดเพิ่มเติม";

export const PROMO_START_DELAY_RANGE = { min: 0, max: 30, fallback: 2 } as const;
export const PROMO_INTERVAL_RANGE = { min: 5, max: 120, fallback: 18 } as const;
export const PROMO_DISPLAY_RANGE = { min: 4, max: 30, fallback: 10 } as const;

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

export const DEFAULT_MASCOT_PROMOS: MascotPromosConfig = {
  enabled: true,
  startAfterIntroSeconds: 2,
  intervalSeconds: 18,
  displaySeconds: 10,
  order: "sequential",
  items: [
    {
      id: "promo-ai-kickstarter-3",
      name: "AI Kickstarter Camp 3",
      category: "ค่าย",
      enabled: true,
      ctaLabel: "ดูรายละเอียดค่าย",
      linkUrl: "",
      expiresAt: "2026-12-13T23:59:00+07:00",
      pose: "point",
      messageOrder: "sequential",
      messages: [
        {
          id: "msg-1",
          text: "เห้ย นายรู้ไหมว่า **Hamster Hub** มีค่ายใหม่ด้วยนะ !",
          pose: "point",
        },
        {
          id: "msg-2",
          text: "จัดเต็ม 3 วัน ปูพื้นฐานตั้งแต่ 0 ทำได้ทั้ง **AI, เกม และเว็บ** เลยนะ",
          pose: "talk",
        },
        {
          id: "msg-3",
          text: "มากับเพื่อน 3 คน เหลือแค่ **90 บาท** เอง กดดูรายละเอียดได้เลย!",
          pose: "jump",
        },
      ],
    },
  ],
};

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
  promos: DEFAULT_MASCOT_PROMOS,
};

const VALID_POSES = new Set<string>(["auto", ...MASCOT_POSES]);
const VALID_ORDERS = new Set<string>(["sequential", "random"]);
const META_BY_KEY = new Map<MascotEventKey, MascotEventMeta>(
  MASCOT_EVENTS.map((meta) => [meta.key, meta]),
);

function clonePromoItem(item: MascotPromoItem): MascotPromoItem {
  return {
    ...item,
    messages: item.messages.map((msg) => ({ ...msg })),
  };
}

function cloneDefaultPromos(): MascotPromosConfig {
  return {
    ...DEFAULT_MASCOT_PROMOS,
    items: DEFAULT_MASCOT_PROMOS.items.map(clonePromoItem),
  };
}

function cloneDefaultScript(): MascotScript {
  const events = {} as Record<MascotEventKey, MascotScriptEntry>;
  for (const meta of MASCOT_EVENTS) {
    events[meta.key] = { ...DEFAULT_MASCOT_SCRIPT.events[meta.key] };
  }
  return { version: 1, events, promos: cloneDefaultPromos() };
}

function sanitizeText(raw: string): string {
  // Normalize CRLF/CR to LF and strip ASCII control chars (0x00-0x1F, 0x7F) except \n (0x0A).
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\x00-\x09\x0B-\x1F\x7F]/g, "")
    .trim();
}

function sanitizeSingleLine(raw: string): string {
  return raw
    .replace(/[\r\n]+/g, " ")
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim();
}

function sanitizeId(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

export function isValidPromoLinkUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed === "") return true;
  if (trimmed.length > MASCOT_PROMO_URL_MAX_LENGTH) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function isPromoExpired(
  item: Pick<MascotPromoItem, "expiresAt">,
  nowMs: number = Date.now(),
): boolean {
  if (!item.expiresAt) return false;
  const expiryMs = Date.parse(item.expiresAt);
  if (!Number.isFinite(expiryMs)) return false;
  return nowMs >= expiryMs;
}

export function getActivePromoMessages(
  item: Pick<MascotPromoItem, "messages">,
): MascotPromoMessage[] {
  return item.messages.filter((msg) => msg.text.trim().length > 0);
}

export function isPromoActive(
  item: MascotPromoItem,
  nowMs: number = Date.now(),
): boolean {
  if (!item.enabled) return false;
  if (isPromoExpired(item, nowMs)) return false;
  return getActivePromoMessages(item).length > 0 || item.name.trim().length > 0;
}

export function resolvePromoPose(
  item: Pick<MascotPromoItem, "pose">,
  message?: Pick<MascotPromoMessage, "pose"> | null,
): MascotPose {
  if (message && message.pose !== "auto") return message.pose;
  if (item.pose !== "auto") return item.pose;
  return "point";
}

let uniqueCounter = 0;

function nextUniqueSuffix(): string {
  uniqueCounter += 1;
  return `${Date.now().toString(36)}-${uniqueCounter.toString(36)}`;
}

export function createEmptyPromoMessage(id?: string): MascotPromoMessage {
  return {
    id: id ? sanitizeId(id, `msg-${nextUniqueSuffix()}`) : `msg-${nextUniqueSuffix()}`,
    text: "",
    pose: "auto",
  };
}

export function createEmptyPromoItem(
  category: string = MASCOT_PROMO_CATEGORY_PRESETS[0],
): MascotPromoItem {
  const safeCategory =
    sanitizeSingleLine(category).slice(0, MASCOT_PROMO_CATEGORY_MAX_LENGTH) ||
    MASCOT_PROMO_CATEGORY_PRESETS[0];
  return {
    id: `promo-${nextUniqueSuffix()}`,
    name: "Event ใหม่",
    category: safeCategory,
    enabled: true,
    ctaLabel: DEFAULT_PROMO_CTA_LABEL,
    linkUrl: "",
    expiresAt: null,
    pose: "point",
    messageOrder: "sequential",
    messages: [
      {
        id: `msg-${nextUniqueSuffix()}`,
        text: "เห้ย นายรู้ไหมว่า **Hamster Hub** มีค่ายใหม่ด้วยนะ !",
        pose: "auto",
      },
    ],
  };
}

function normalizeBoundedInt(
  raw: unknown,
  range: { min: number; max: number; fallback: number },
  label: string,
  errors: string[],
): number {
  if (raw === undefined) return range.fallback;
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    errors.push(`${label} must be a number`);
    return range.fallback;
  }
  const rounded = Math.round(raw);
  if (rounded < range.min || rounded > range.max) {
    errors.push(`${label} must be between ${range.min} and ${range.max}`);
    return Math.min(range.max, Math.max(range.min, rounded));
  }
  return rounded;
}

function normalizePromoMessages(
  rawItem: Record<string, unknown>,
  itemLabel: string,
  errors: string[],
): MascotPromoMessage[] {
  const result: MascotPromoMessage[] = [];
  const usedMsgIds = new Set<string>();

  if (Array.isArray(rawItem.messages)) {
    for (let idx = 0; idx < rawItem.messages.length; idx += 1) {
      const rawMsg = rawItem.messages[idx];
      if (!rawMsg || typeof rawMsg !== "object" || Array.isArray(rawMsg)) {
        errors.push(`${itemLabel}.messages[${idx}]: must be an object`);
        continue;
      }
      const msgObj = rawMsg as Record<string, unknown>;
      const fallbackId = `msg-${idx + 1}`;
      let msgId = typeof msgObj.id === "string" ? sanitizeId(msgObj.id, fallbackId) : fallbackId;
      while (usedMsgIds.has(msgId)) {
        msgId = `${msgId}-${idx + 1}`;
      }
      usedMsgIds.add(msgId);

      let text = "";
      if (msgObj.text !== undefined) {
        if (typeof msgObj.text !== "string") {
          errors.push(`${itemLabel}.messages[${idx}]: text must be a string`);
        } else {
          const cleaned = sanitizeText(msgObj.text);
          if (cleaned.length > MASCOT_TEXT_MAX_LENGTH) {
            errors.push(`${itemLabel}.messages[${idx}]: text exceeds ${MASCOT_TEXT_MAX_LENGTH} characters`);
            text = cleaned.slice(0, MASCOT_TEXT_MAX_LENGTH);
          } else {
            text = cleaned;
          }
        }
      }

      let pose: MascotPoseChoice = "auto";
      if (msgObj.pose !== undefined) {
        if (typeof msgObj.pose === "string" && VALID_POSES.has(msgObj.pose)) {
          pose = msgObj.pose as MascotPoseChoice;
        } else {
          errors.push(`${itemLabel}.messages[${idx}]: invalid pose`);
        }
      }

      result.push({ id: msgId, text, pose });
    }
    return result;
  }

  // Backward-compatible migration if a single legacy `text` field was provided instead of `messages[]`.
  if (typeof rawItem.text === "string") {
    const cleaned = sanitizeText(rawItem.text);
    if (cleaned.length > MASCOT_TEXT_MAX_LENGTH) {
      errors.push(`${itemLabel}: text exceeds ${MASCOT_TEXT_MAX_LENGTH} characters`);
      result.push({ id: "msg-1", text: cleaned.slice(0, MASCOT_TEXT_MAX_LENGTH), pose: "auto" });
    } else if (cleaned.length > 0) {
      result.push({ id: "msg-1", text: cleaned, pose: "auto" });
    }
  } else if (rawItem.messages !== undefined) {
    errors.push(`${itemLabel}.messages: must be an array`);
  }

  return result;
}

function normalizePromos(
  rawPromos: unknown,
  errors: string[],
): MascotPromosConfig {
  const def = cloneDefaultPromos();
  if (rawPromos === undefined) {
    return def;
  }
  if (!rawPromos || typeof rawPromos !== "object" || Array.isArray(rawPromos)) {
    errors.push("promos: must be an object");
    return def;
  }

  const obj = rawPromos as Record<string, unknown>;
  let enabled = def.enabled;
  if (obj.enabled !== undefined) {
    if (typeof obj.enabled === "boolean") {
      enabled = obj.enabled;
    } else {
      errors.push("promos.enabled: must be a boolean");
    }
  }

  const startAfterIntroSeconds = normalizeBoundedInt(
    obj.startAfterIntroSeconds,
    PROMO_START_DELAY_RANGE,
    "promos.startAfterIntroSeconds",
    errors,
  );
  const intervalSeconds = normalizeBoundedInt(
    obj.intervalSeconds,
    PROMO_INTERVAL_RANGE,
    "promos.intervalSeconds",
    errors,
  );
  const displaySeconds = normalizeBoundedInt(
    obj.displaySeconds,
    PROMO_DISPLAY_RANGE,
    "promos.displaySeconds",
    errors,
  );

  let order: MascotPromoOrder = def.order;
  if (obj.order !== undefined) {
    if (typeof obj.order === "string" && VALID_ORDERS.has(obj.order)) {
      order = obj.order as MascotPromoOrder;
    } else {
      errors.push("promos.order: invalid order");
    }
  }

  let items: MascotPromoItem[] = def.items;
  if (obj.items !== undefined) {
    if (!Array.isArray(obj.items)) {
      errors.push("promos.items: must be an array");
    } else {
      items = [];
      const usedIds = new Set<string>();
      for (let i = 0; i < obj.items.length; i += 1) {
        const rawEntry = obj.items[i];
        const label = `promos.items[${i}]`;
        if (!rawEntry || typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
          errors.push(`${label}: must be an object`);
          continue;
        }
        const entry = rawEntry as Record<string, unknown>;

        const fallbackId = `promo-${i + 1}`;
        let id = typeof entry.id === "string" ? sanitizeId(entry.id, fallbackId) : fallbackId;
        let dedupe = 2;
        while (usedIds.has(id)) {
          id = `${sanitizeId(fallbackId, "promo")}-${dedupe}`;
          dedupe += 1;
        }
        usedIds.add(id);

        let name = `Event ${i + 1}`;
        if (entry.name !== undefined) {
          if (typeof entry.name !== "string") {
            errors.push(`${label}.name: must be a string`);
          } else {
            const cleaned = sanitizeSingleLine(entry.name);
            if (cleaned.length > MASCOT_PROMO_NAME_MAX_LENGTH) {
              errors.push(`${label}.name: exceeds ${MASCOT_PROMO_NAME_MAX_LENGTH} characters`);
              name = cleaned.slice(0, MASCOT_PROMO_NAME_MAX_LENGTH);
            } else {
              name = cleaned || `Event ${i + 1}`;
            }
          }
        }

        let category: string = MASCOT_PROMO_CATEGORY_PRESETS[0];
        if (entry.category !== undefined) {
          if (typeof entry.category !== "string") {
            errors.push(`${label}.category: must be a string`);
          } else {
            const cleaned = sanitizeSingleLine(entry.category);
            if (cleaned.length > MASCOT_PROMO_CATEGORY_MAX_LENGTH) {
              errors.push(`${label}.category: exceeds ${MASCOT_PROMO_CATEGORY_MAX_LENGTH} characters`);
              category = cleaned.slice(0, MASCOT_PROMO_CATEGORY_MAX_LENGTH);
            } else {
              category = cleaned;
            }
          }
        }

        let itemEnabled = true;
        if (entry.enabled !== undefined) {
          if (typeof entry.enabled === "boolean") {
            itemEnabled = entry.enabled;
          } else {
            errors.push(`${label}.enabled: must be a boolean`);
          }
        }

        let ctaLabel = "";
        if (entry.ctaLabel !== undefined) {
          if (typeof entry.ctaLabel !== "string") {
            errors.push(`${label}.ctaLabel: must be a string`);
          } else {
            const cleaned = sanitizeSingleLine(entry.ctaLabel);
            if (cleaned.length > MASCOT_PROMO_CTA_MAX_LENGTH) {
              errors.push(`${label}.ctaLabel: exceeds ${MASCOT_PROMO_CTA_MAX_LENGTH} characters`);
              ctaLabel = cleaned.slice(0, MASCOT_PROMO_CTA_MAX_LENGTH);
            } else {
              ctaLabel = cleaned;
            }
          }
        }

        let linkUrl = "";
        if (entry.linkUrl !== undefined) {
          if (typeof entry.linkUrl !== "string") {
            errors.push(`${label}.linkUrl: must be a string`);
          } else {
            const cleaned = entry.linkUrl.trim();
            if (isValidPromoLinkUrl(cleaned)) {
              linkUrl = cleaned;
            } else {
              errors.push(`${label}.linkUrl: must be an https:// URL`);
            }
          }
        }

        let expiresAt: string | null = null;
        if (entry.expiresAt !== undefined && entry.expiresAt !== null) {
          if (typeof entry.expiresAt !== "string") {
            errors.push(`${label}.expiresAt: must be an ISO date string or null`);
          } else {
            const cleaned = entry.expiresAt.trim();
            if (cleaned === "") {
              expiresAt = null;
            } else if (Number.isFinite(Date.parse(cleaned))) {
              expiresAt = cleaned;
            } else {
              errors.push(`${label}.expiresAt: invalid date`);
            }
          }
        }

        let pose: MascotPoseChoice = "auto";
        if (entry.pose !== undefined) {
          if (typeof entry.pose === "string" && VALID_POSES.has(entry.pose)) {
            pose = entry.pose as MascotPoseChoice;
          } else {
            errors.push(`${label}.pose: invalid pose`);
          }
        }

        let messageOrder: MascotPromoOrder = "sequential";
        if (entry.messageOrder !== undefined) {
          if (typeof entry.messageOrder === "string" && VALID_ORDERS.has(entry.messageOrder)) {
            messageOrder = entry.messageOrder as MascotPromoOrder;
          } else {
            errors.push(`${label}.messageOrder: invalid order`);
          }
        }

        const messages = normalizePromoMessages(entry, label, errors);

        items.push({
          id,
          name,
          category,
          enabled: itemEnabled,
          ctaLabel,
          linkUrl,
          expiresAt,
          pose,
          messageOrder,
          messages,
        });
      }
    }
  }

  return {
    enabled,
    startAfterIntroSeconds,
    intervalSeconds,
    displaySeconds,
    order,
    items,
  };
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

  if (rawEvents) {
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
  }

  script.promos = normalizePromos(root.promos, errors);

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
