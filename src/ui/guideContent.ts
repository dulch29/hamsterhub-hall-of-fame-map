import type { AwardGroup } from "../data/demoAwards";
import { provinceNames } from "../geo/provinces";
import { provinceRecipients } from "../data/provinceRecipients";
import { studentCompetitions } from "../data/studentCompetitions";
import {
  DEFAULT_MASCOT_SCRIPT,
  renderMascotText,
  stripEmphasis,
  type MascotEventKey,
  type MascotScript,
} from "../mascot/mascotScript";

export const GUIDE_WELCOME = "เลือกตึกบนแผนที่เพื่อดูผลงานน้องๆ ได้เลย!";
export const GUIDE_MAP_HELP = "ลากหมุนแผนที่ได้ และแตะตึกเพื่อดูรายชื่อน้องๆ";
export const GUIDE_COMPETITIONS = "เลือกรายการเพื่อดูผลงานได้เลย";
export const GUIDE_PRESENTATION = "เลื่อนดูสไลด์หรือเปิด PDF ได้เลย";

export type NarrationResult = {
  key: MascotEventKey;
  text: string;
};

export function provinceNarrationEvent(
  group: AwardGroup,
  script: MascotScript = DEFAULT_MASCOT_SCRIPT,
): NarrationResult {
  const province = provinceNames[group.province];
  const count = provinceRecipients(group).length;
  const key: MascotEventKey = count ? "province" : "provinceEmpty";
  return {
    key,
    text: stripEmphasis(renderMascotText(script.events[key].text, { province, count })),
  };
}

export function provinceNarration(
  group: AwardGroup,
  script: MascotScript = DEFAULT_MASCOT_SCRIPT,
): string {
  return provinceNarrationEvent(group, script).text;
}

export function provinceNarrationHighlights(group: AwardGroup): Array<{ text: string; className: string }> {
  const province = provinceNames[group.province];
  const count = provinceRecipients(group).length;
  if (!count) {
    return [{ text: province, className: "explainer__hl-province" }];
  }
  return [
    { text: province, className: "explainer__hl-province" },
    { text: `${count} คน`, className: "explainer__hl-count" },
  ];
}

export function studentNarrationEvent(
  group: AwardGroup,
  studentId: string,
  script: MascotScript = DEFAULT_MASCOT_SCRIPT,
): NarrationResult {
  const row = provinceRecipients(group).find((item) => item.kid.id === studentId);
  if (!row) return { key: "studentNoWork", text: GUIDE_COMPETITIONS };
  const province = provinceNames[group.province];
  const name = row.kid.nickname?.trim() || row.kid.displayName;
  const competitions = studentCompetitions(group, studentId);
  const featured = competitions.find((entry) => entry.project) ?? competitions[0];
  if (featured?.project) {
    return {
      key: "student",
      text: stripEmphasis(
        renderMascotText(script.events.student.text, {
          name,
          project: featured.project.title,
          province,
        }),
      ),
    };
  }
  if (competitions.length) {
    const title = competitions[0]?.award.title.trim();
    if (title) {
      return {
        key: "studentCompetition",
        text: stripEmphasis(
          renderMascotText(script.events.studentCompetition.text, {
            name,
            competition: title,
            province,
          }),
        ),
      };
    }
  }
  return {
    key: "studentNoWork",
    text: stripEmphasis(
      renderMascotText(script.events.studentNoWork.text, {
        name,
        province,
      }),
    ),
  };
}

export function studentNarration(
  group: AwardGroup,
  studentId: string,
  script: MascotScript = DEFAULT_MASCOT_SCRIPT,
): string {
  return studentNarrationEvent(group, studentId, script).text;
}

export function guideChoices(groups: readonly AwardGroup[]) {
  return groups.flatMap((group) => {
    const rows = provinceRecipients(group);
    return rows.length ? [{ id: group.id, label: provinceNames[group.province], count: rows.length }] : [];
  });
}
