#!/usr/bin/env node
// Mescla partes de um curso escritas separadamente (ex.: content/parts/java-part2.json) no arquivo principal.
// Uso: node scripts/merge-course-parts.mjs content/courses/java.json content/parts/java-part2.json
import { readFileSync, writeFileSync } from 'node:fs';
const [main, ...parts] = process.argv.slice(2);
const course = JSON.parse(readFileSync(main, 'utf8'));
for (const p of parts) {
  const part = JSON.parse(readFileSync(p, 'utf8'));
  const compIds = new Set(course.competencies.map((c) => c.id));
  for (const c of part.competencies || []) if (!compIds.has(c.id)) course.competencies.push(c);
  const modIds = new Set(course.modules.map((m) => m.id));
  for (const m of part.modules || []) if (!modIds.has(m.id)) course.modules.push(m);
  if (part.finalAssessment) course.finalAssessment = part.finalAssessment;
  if (part.projects) course.projects = [...(course.projects || []), ...part.projects.filter((x) => !(course.projects || []).some((y) => y.id === x.id))];
}
course.completeness = course.finalAssessment && course.modules.every((m) => m.status === 'available') ? 'complete' : 'expanding';
writeFileSync(main, JSON.stringify(course, null, 2) + '\n');
console.log(`${main}: ${course.modules.length} módulos, completeness=${course.completeness}`);
