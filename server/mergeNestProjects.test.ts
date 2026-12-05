import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeNestProjects } from './mergeNestProjects.js';
import { createDiscoveryDemo } from '../src/mock/discovery.js';

test('updates linked projects in kids, featured cards, recipient references and presentations', () => {
 const data = createDiscoveryDemo(false);
 const kid = data.kids.find(k => k.projects.length)!;
 const project = kid.projects[0]!;
 project.url = 'https://www.hamsterhub.co/nest/p/live';
 const nest = { slug: 'live', title: 'Live title', description: 'Updated', posterUrl: 'https://example.test/p.png', videoUrl: 'https://example.test/v.mp4', updatedAt: '2026-12-05T00:00:00Z' };
 const result = mergeNestProjects(data, [nest]);
 assert.equal(result.kids.find(k => k.id === kid.id)!.projects[0]!.title, 'Live title');
 assert.equal(project.title === 'Live title', false);
 for (const g of result.groups) for (const a of g.awards) for (const k of a.recipients) if (k.id === kid.id) assert.equal(k.projects[0]!.title, 'Live title');
});

test('ambiguous title matches leave existing data intact', () => {
 const data = createDiscoveryDemo(false);
 const project = data.kids.find(k => k.projects.length)!.projects[0]!;
 const nest = { slug: 'one', title: project.title, description: 'Wrong', posterUrl: null, videoUrl: null, updatedAt: '' };
 assert.deepEqual(mergeNestProjects(data, [nest, { ...nest, slug: 'two' }]), data);
});
