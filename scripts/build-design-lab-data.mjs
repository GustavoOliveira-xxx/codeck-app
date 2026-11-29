#!/usr/bin/env node
// Extrai do catálogo a aula usada pelo laboratório de design (mesma aula real nas três propostas).
// Uso: node scripts/build-design-lab-data.mjs  -> frontend/src/design-lab/lesson.json
import { readFileSync, writeFileSync } from 'node:fs';
const COURSE = 'javascript', LESSON = 'javascript-repeticao';
const c = JSON.parse(readFileSync(`content/courses/${COURSE}.json`, 'utf8'));
let module, unit, lesson;
for (const m of c.modules) for (const u of m.units) for (const l of u.lessons) if (l.id === LESSON) { module = m; unit = u; lesson = l; }
const out = {
  course: { id: c.id, version: c.version, title: c.title, standard: c.standard },
  module: { id: module.id, title: module.title, lessons: module.units.flatMap((u) => u.lessons.map((l) => ({ id: l.id, title: l.title, minutes: l.minutes }))) },
  unit: { id: unit.id, title: unit.title },
  courseLessons: c.modules.filter((m) => m.status === 'available').reduce((n, m) => n + m.units.reduce((k, u) => k + u.lessons.length, 0), 0),
  otherCourses: ['java', 'python', 'sql'].map((id) => {
    const o = JSON.parse(readFileSync(`content/courses/${id}.json`, 'utf8'));
    return { id, title: o.title, lessons: o.modules.reduce((n, m) => n + m.units.reduce((k, u) => k + u.lessons.length, 0), 0) };
  }),
  // Sem gabaritos: dos exercícios 1 a 4 ficam só id, tipo e enunciado. O FizzBuzz mantém os casos de teste,
  // necessários para a correção real no navegador (o primeiro caso já é mostrado ao estudante como exemplo).
  lesson: {
    ...lesson,
    exercises: lesson.exercises.map((e) => (e.type === 'code'
      ? { id: e.id, type: e.type, difficulty: e.difficulty, competency: e.competency, prompt: e.prompt, language: e.language, starter: e.starter, tests: e.tests, hint: e.hint }
      : { id: e.id, type: e.type, difficulty: e.difficulty, competency: e.competency, prompt: e.prompt })),
  },
};
writeFileSync('frontend/src/design-lab/lesson.json', JSON.stringify(out, null, 1) + '\n');
console.log(`aula ${lesson.id}: ${lesson.exercises.length} exercícios`);
