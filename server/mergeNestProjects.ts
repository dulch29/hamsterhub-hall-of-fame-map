import type { SheetHallOfFameData } from './sheets.js';
import type { Project } from '../src/types.js';

export type PublicNestProject = {
  slug: string; title: string; description: string; posterUrl: string | null;
  videoUrl: string | null; updatedAt: string;
};

export function mergeNestProjects(data: SheetHallOfFameData, projects: PublicNestProject[]): SheetHallOfFameData {
  const normalize = (title: string) => title.normalize('NFC').toLocaleLowerCase().replace(/[^a-z0-9\u0e00-\u0e7f]/g, '');
  const bySlug = new Map(projects.map(p => [p.slug, p]));
  const byTitle = new Map<string, PublicNestProject[]>();
  for (const p of projects) { const key = normalize(p.title); byTitle.set(key, [...(byTitle.get(key) ?? []), p]); }
  const matches = new Map<string, PublicNestProject>();
  const kids = data.kids.map(kid => {
    const updated = kid.projects.map(project => {
      let slug = '';
      try { const url = new URL(project.url); if (url.origin === 'https://www.hamsterhub.co' && url.pathname.startsWith('/nest/p/')) slug = decodeURIComponent(url.pathname.slice(8)); } catch {}
      const candidates = byTitle.get(normalize(project.title)) ?? [];
      const nest = slug ? bySlug.get(slug) : candidates.length === 1 ? candidates[0] : undefined;
      if (!nest) return project;
      matches.set(`${kid.id}\n${project.id}`, nest);
      return { ...project, title: nest.title, shortDescription: nest.description,
        thumbnailUrl: nest.posterUrl, url: `https://www.hamsterhub.co/nest/p/${encodeURIComponent(nest.slug)}`,
        createdAt: nest.updatedAt || project.createdAt } satisfies Project;
    });
    return { ...kid, projects: updated, featuredProject: updated.find(p => p.id === kid.featuredProjectId) ?? null };
  });
  const byKid = new Map(kids.map(kid => [kid.id, kid]));
  const groups = data.groups.map(group => ({ ...group,
    awards: group.awards.map(award => ({ ...award, recipients: award.recipients.map(kid => byKid.get(kid.id) ?? kid) })),
    competitionEntries: group.competitionEntries?.map(entry => {
      const nest = matches.get(`${entry.kidId}\n${entry.projectId}`);
      if (!nest) return entry;
      const slides = nest.videoUrl ? [{ url: nest.videoUrl, alt: nest.title, type: 'video' as const, ...(nest.posterUrl ? { poster: nest.posterUrl } : {}) }]
        : nest.posterUrl ? [{ url: nest.posterUrl, alt: nest.title, type: 'image' as const }] : [];
      return { ...entry, slides };
    }),
  }));
  return { kids, groups };
}
