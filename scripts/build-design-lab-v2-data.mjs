#!/usr/bin/env node
// Extrai do catálogo a aula do laboratório de design 2 (tema escuro, movimento e ofensiva).
// Uso: node scripts/build-design-lab-v2-data.mjs  -> frontend/src/design-lab-v2/lesson.json
import { readFileSync, writeFileSync } from 'node:fs';
const COURSE = 'html', LESSON = 'html-estrutura', DEBUG = 'html-estrutura-ex5';
const c = JSON.parse(readFileSync(`content/courses/${COURSE}.json`, 'utf8'));
let module, unit, lesson;
for (const m of c.modules) for (const u of m.units) for (const l of u.lessons) if (l.id === LESSON) { module = m; unit = u; lesson = l; }
const debug = lesson.exercises.find((e) => e.id === DEBUG);
const out = {
  course: { id: c.id, version: c.version, title: c.title, lessons: c.modules.reduce((n, m) => n + m.units.reduce((k, u) => k + u.lessons.length, 0), 0) },
  module: { id: module.id, title: module.title, lessons: module.units.flatMap((u) => u.lessons.map((l) => ({ id: l.id, title: l.title, minutes: l.minutes }))) },
  unit: { id: unit.id, title: unit.title },
  modules: c.modules.map((m) => ({ id: m.id, title: m.title, lessons: m.units.reduce((k, u) => k + u.lessons.length, 0) })),
  // Modelo do estudante: sem gabarito nem feedback (mesma regra da API).
  lesson: {
    id: lesson.id, title: lesson.title, objective: lesson.objective, minutes: lesson.minutes, content: lesson.content,
    exercises: lesson.exercises.map((e) => (e.id === DEBUG
      ? { id: e.id, type: e.type, difficulty: e.difficulty, prompt: e.prompt, code: e.code, language: e.language, hint: e.hint, options: e.options.map((o) => ({ id: o.id, text: o.text })) }
      : { id: e.id, type: e.type, difficulty: e.difficulty, prompt: e.prompt })),
  },
  // Resposta que a API devolveria depois de corrigir a tentativa. Fica separada do modelo do estudante e só é lida
  // pelo simulador de correção do lab, que reproduz o retorno do servidor sem rede.
  graderResponse: {
    bugLine: debug.bugLine,
    correct: debug.options.find((o) => !o.feedback)?.id,
    explanation: debug.explanation,
    feedback: Object.fromEntries(debug.options.filter((o) => o.feedback).map((o) => [o.id, o.feedback])),
  },
};
writeFileSync('frontend/src/design-lab-v2/lesson.json', JSON.stringify(out, null, 1) + '\n');
console.log(`aula ${lesson.id}: ${lesson.exercises.length} exercícios, depuração ${DEBUG}`);
