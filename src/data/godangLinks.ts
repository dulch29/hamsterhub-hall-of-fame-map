const GODANG_PROJECT_BASE = "https://www.hamsterhub.co/nest/p/";

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9\u0e00-\u0e7f]+/g, "").trim();
}

const GODANG_SLUGS: Readonly<Record<string, string>> = {
  "smartparkin": "smartparkin-222fa40a",
  "lookatthesky": "look-at-the-sky",
  "microimmersivesiminitializeoverrideprotocol": "micro-immersive-sim-initialize-override-protocol",
  "trustmeimanengineer": "trust-me-i-m-an-engineer-9874b385",
  "storiesunfold": "stories-unfold-98757599",
  "iotstartup": "iot-startup-9cc0e4af",
  "chiangraitokmitl": "chiang-rai-to-kmitl-9879719e",
  "slopslayer": "slop-slayer-98790051",
  "trippick": "trippick-987867b4",
  "growa": "growa-222e77a3",
  "kepmudเก็บหมุด": "kepmud-9cc048e0",
  "moodmorph": "moodmorph-9874e2af",
  "thirdeye": "third-eye-c056a807",
  "respira": "respira-ede13fb0",
  "lamptag": "lamptag-9879041f",
  "makearailway": "make-a-railway-98753445",
  "5minstillwedown": "5-mins-till-we-down-98739f64",
  "drainguard": "drain-guard-98750900",
  "บ้านแพนกวินbanpenguin": "ban-penguin-98793bc7",
  "banpenguin": "ban-penguin-98793bc7",
  "gigglesmap": "giggles-maps-upgraded-final-9874ccbe",
  "gigglesmaps": "giggles-maps-upgraded-final-9874ccbe",
  "floodlinkกล่องสื่อสารสองทางเพื่อผู้เปราะบางในภาวะน้ำท่วม": "floodlink-987b2808",
  "floodlink": "floodlink-987b2808",
  "junkcat": "junkcat-979d0e5c",
  "reslash": "slash-speed-prototype",
  "roomrun": "runroom-9879a7ca",
};

export function resolveGodangProjectUrl(title: string | null | undefined, projectUrl?: string | null): string | null {
  if (projectUrl && projectUrl.startsWith(GODANG_PROJECT_BASE)) return projectUrl;
  if (!title) return null;
  const slug = GODANG_SLUGS[normalizeTitle(title)];
  return slug ? `${GODANG_PROJECT_BASE}${slug}` : null;
}
