package br.com.ck.codeck.content;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Índice imutável de uma versão de curso: aulas em ordem pedagógica e exercícios (inclui variantes e alternativas). */
public final class CourseIndex {
    public record LessonRef(String id, String courseId, String moduleId, String unitId, String kind, JsonNode node, int order) {
        public double passScore() { return node.path("passScore").asDouble(0.7); }
        public boolean scored() { return "challenge".equals(kind) || "final".equals(kind); }
    }

    /** role: main (exercício da aula), variant (questão equivalente), alternative (substitui um code sem executor). */
    public record ExerciseRef(String id, String courseId, String lessonId, String role, String parentId, JsonNode node) {
        public String type() { return node.path("type").asText(); }
        public String competency() { return node.path("competency").asText(); }
        public boolean required() { return "main".equals(role) && node.path("required").asBoolean(true); }
    }

    public record ModuleRef(String id, JsonNode node, List<String> lessonIds, String challengeId) {
        public boolean available() { return "available".equals(node.path("status").asText()); }
    }

    private final String id;
    private final int version;
    private final JsonNode doc;
    private final List<LessonRef> lessons = new ArrayList<>();
    private final Map<String, LessonRef> lessonById = new LinkedHashMap<>();
    private final Map<String, ExerciseRef> exerciseById = new LinkedHashMap<>();
    private final List<ModuleRef> modules = new ArrayList<>();
    private final Map<String, String> competencyTitles = new LinkedHashMap<>();

    public CourseIndex(JsonNode doc) {
        this.doc = doc;
        this.id = doc.path("id").asText();
        this.version = doc.path("version").asInt();
        doc.path("competencies").forEach(c -> competencyTitles.put(c.path("id").asText(), c.path("title").path("pt-BR").asText()));
        int order = 0;
        for (JsonNode m : doc.path("modules")) {
            String moduleId = m.path("id").asText();
            List<String> ids = new ArrayList<>();
            for (JsonNode u : m.path("units")) {
                for (JsonNode l : u.path("lessons")) {
                    addLesson(new LessonRef(l.path("id").asText(), id, moduleId, u.path("id").asText(), l.path("kind").asText(), l, order++));
                    ids.add(l.path("id").asText());
                }
            }
            String challengeId = null;
            if (m.has("challenge")) {
                JsonNode ch = m.get("challenge");
                challengeId = ch.path("id").asText();
                addLesson(new LessonRef(challengeId, id, moduleId, null, "challenge", ch, order++));
            }
            modules.add(new ModuleRef(moduleId, m, List.copyOf(ids), challengeId));
        }
        if (doc.has("finalAssessment")) {
            JsonNode f = doc.get("finalAssessment");
            addLesson(new LessonRef(f.path("id").asText(), id, null, null, "final", f, order));
        }
    }

    private void addLesson(LessonRef ref) {
        lessons.add(ref);
        lessonById.put(ref.id(), ref);
        for (JsonNode e : ref.node().path("exercises")) {
            String exId = e.path("id").asText();
            exerciseById.put(exId, new ExerciseRef(exId, id, ref.id(), "main", null, e));
            for (JsonNode v : e.path("variants")) exerciseById.put(v.path("id").asText(), new ExerciseRef(v.path("id").asText(), id, ref.id(), "variant", exId, v));
            if (e.has("alternative")) {
                JsonNode a = e.get("alternative");
                exerciseById.put(a.path("id").asText(), new ExerciseRef(a.path("id").asText(), id, ref.id(), "alternative", exId, a));
            }
        }
    }

    public String id() { return id; }
    public int version() { return version; }
    public JsonNode doc() { return doc; }
    public List<LessonRef> lessons() { return Collections.unmodifiableList(lessons); }
    public List<ModuleRef> modules() { return Collections.unmodifiableList(modules); }
    public Optional<LessonRef> lesson(String lessonId) { return Optional.ofNullable(lessonById.get(lessonId)); }
    public Optional<ExerciseRef> exercise(String exerciseId) { return Optional.ofNullable(exerciseById.get(exerciseId)); }
    public Map<String, ExerciseRef> exercises() { return Collections.unmodifiableMap(exerciseById); }
    public boolean complete() { return "complete".equals(doc.path("completeness").asText()); }
    public String competencyTitle(String comp) { return competencyTitles.getOrDefault(comp, comp); }
    public Optional<ModuleRef> module(String moduleId) { return modules.stream().filter(m -> m.id().equals(moduleId)).findFirst(); }

    /** Exercícios obrigatórios de uma aula (main + required). */
    public List<ExerciseRef> requiredExercises(String lessonId) {
        return exerciseById.values().stream().filter(e -> e.lessonId().equals(lessonId) && e.required()).toList();
    }

    public List<String> languages() {
        List<String> out = new ArrayList<>();
        doc.path("languages").forEach(n -> out.add(n.asText()));
        return out;
    }
}
