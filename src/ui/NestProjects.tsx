import { useEffect, useState } from 'react';
import './nest-projects.css';

type NestProject = {
  slug: string; title: string; teamName: string;
  description: string; category: string; videoUrl: string | null; posterUrl: string | null; updatedAt: string;
};

type Page = { projects: NestProject[]; nextCursor: string | null };

function parsePage(value: unknown): Page {
  if (!value || typeof value !== 'object') throw new Error('รูปแบบข้อมูลไม่ถูกต้อง');
  const data = value as { projects?: unknown; nextCursor?: unknown };
  if (!Array.isArray(data.projects)) throw new Error('ไม่พบรายการโปรเจกต์');
  const projects = data.projects.filter((item): item is NestProject => {
    if (!item || typeof item !== 'object') return false;
    const p = item as Partial<NestProject>;
    return typeof p.slug === 'string' && typeof p.title === 'string' && typeof p.teamName === 'string' && typeof p.description === 'string';
  });
  return { projects, nextCursor: typeof data.nextCursor === 'string' ? data.nextCursor : null };
}

export function NestProjects() {
  const [query, setQuery] = useState('');
  const [projects, setProjects] = useState<NestProject[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ limit: '50' });
      if (query.trim()) params.set('q', query.trim());
      void fetch(`/api/nest-projects?${params}`, { signal: controller.signal, cache: 'no-store' })
        .then(async (response) => {
          if (!response.ok) throw new Error(response.status === 503 ? 'ยังไม่ได้ตั้งค่าแหล่งข้อมูล' : 'โหลดโปรเจกต์ไม่สำเร็จ');
          return parsePage(await response.json());
        })
        .then((page) => { if (!controller.signal.aborted) { setProjects(page.projects); setCursor(page.nextCursor); } })
        .catch((failure: unknown) => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'เกิดข้อผิดพลาด'); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, query ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, generation]);

  const loadMore = async () => {
    if (!cursor || loading) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '50', cursor });
      if (query.trim()) params.set('q', query.trim());
      const response = await fetch(`/api/nest-projects?${params}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('โหลดหน้าถัดไปไม่สำเร็จ');
      const page = parsePage(await response.json());
      setProjects((current) => [...current, ...page.projects]);
      setCursor(page.nextCursor);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'เกิดข้อผิดพลาด');
    } finally {
      setLoading(false);
    }
  };

  return <main className="nest-page">
    <header className="nest-header"><a href="https://www.hamsterhub.co/" className="nest-brand">Hamsterhub <span>/ Nest Projects</span></a><span className="nest-live"><i /> Published projects</span></header>
    <section className="nest-intro"><div><p className="nest-kicker">NEST · COMMUNITY PROJECTS</p><h1>Ideas made together.</h1><p>Explore projects created by Hamsterhub teams.</p></div>
      <label className="nest-search"><span aria-hidden="true">⌕</span><span className="visually-hidden">ค้นหาโปรเจกต์หรือทีม</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นชื่อโปรเจกต์หรือทีม" type="search" /></label>
    </section>
    <section className="nest-results" aria-live="polite">
      <div className="nest-results-head"><strong>{loading ? 'กำลังโหลด…' : `${projects.length} โปรเจกต์`}</strong><span>เรียงตามการอัปเดตล่าสุด</span></div>
      {error && <div className="nest-state" role="alert"><p>{error}</p><button onClick={() => setGeneration((value) => value + 1)}>ลองอีกครั้ง</button></div>}
      {!loading && !error && projects.length === 0 && <div className="nest-state"><p>ไม่พบโปรเจกต์ที่ตรงกับการค้นหา</p></div>}
      <div className="nest-grid">{projects.map((project) => <article className="nest-project" key={project.slug}>
        <div className="nest-media">{project.videoUrl ? <video controls preload="none" poster={project.posterUrl ?? undefined} src={project.videoUrl} /> : project.posterUrl ? <img src={project.posterUrl} alt={`ภาพปก ${project.title}`} loading="lazy" /> : <div className="nest-no-media">NEST</div>}</div>
        <div className="nest-project-body"><div className="nest-project-meta"><span>{project.category || 'Project'}</span><time>{project.updatedAt ? new Date(project.updatedAt).toLocaleDateString('th-TH') : ''}</time></div><h2>{project.title}</h2><p className="nest-team">{project.teamName}</p><p className="nest-description">{project.description}</p>
        </div>
      </article>)}</div>
      {cursor && <div className="nest-more"><button disabled={loading} onClick={() => void loadMore()}>{loading ? 'กำลังโหลด…' : 'โหลดเพิ่มเติม'}</button></div>}
    </section>
    <footer className="nest-footer">Hamsterhub · Nest Projects</footer>
  </main>;
}
