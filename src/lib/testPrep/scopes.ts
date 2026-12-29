// Which tests a student can take: the full paper format, or the part of it for one section.
// Pure (no server-only import), so the admin screen, the test page and `npm test` share it.
import {
  FULL_TEST,
  isPassageGroup,
  sameTopic,
  type PaperBlueprintGroup,
  type PaperBlueprintItem,
  type PassagePoolEntry,
  type QuestionPoolCount,
  type TestModuleSettings,
  type TestScope,
} from "./types.ts"; // with the extension so `npm test` (plain Node) can load this module

/** The fields of a bank question that decide which format slots it can fill. */
export interface SlotCandidate {
  section_id: string | null;
  topic: string | null;
  question_type: string;
  difficulty: string | null;
}

export interface PaperSlot {
  group: PaperBlueprintGroup;
  groupIndex: number;
  item: PaperBlueprintItem;
  /** Position on the paper. */
  order: number;
}

export function slotAccepts(slot: PaperSlot, q: SlotCandidate): boolean {
  return (
    q.question_type === slot.group.questionType &&
    (!slot.group.sectionId || q.section_id === slot.group.sectionId) &&
    (!slot.group.topic?.trim() || sameTopic(q.topic, slot.group.topic)) &&
    (slot.item.difficulty === "any" || q.difficulty === slot.item.difficulty)
  );
}

/** Whether a passage can fill a passage slot of the format. */
export function passageFits(
  group: PaperBlueprintGroup,
  passage: Pick<PassagePoolEntry, "sectionId" | "difficulty">,
): boolean {
  const difficulty = group.items[0]?.difficulty ?? "any";
  return (
    (!group.sectionId || passage.sectionId === group.sectionId) &&
    (difficulty === "any" || passage.difficulty === difficulty)
  );
}

/**
 * The stand-alone question slots of a format in the order to fill them: slots asking for a
 * specific topic or difficulty first, so an open slot doesn't use up the only question
 * another slot needs. Passage groups are not included.
 */
export function slotsInPickOrder(groups: PaperBlueprintGroup[]): PaperSlot[] {
  const slots: PaperSlot[] = [];
  groups.forEach((group, groupIndex) => {
    if (isPassageGroup(group)) return;
    group.items.forEach((item) => slots.push({ group, groupIndex, item, order: slots.length }));
  });
  const openness = (s: PaperSlot) =>
    Number(!s.group.topic?.trim()) + Number(s.item.difficulty === "any");
  return [...slots].sort((a, b) => openness(a) - openness(b));
}

/** Passage groups of a format, those asking for a specific difficulty first. */
export function passageGroupsInPickOrder(groups: PaperBlueprintGroup[]): { group: PaperBlueprintGroup; groupIndex: number }[] {
  return groups
    .map((group, groupIndex) => ({ group, groupIndex }))
    .filter(({ group }) => isPassageGroup(group))
    .sort(
      (a, b) =>
        Number((a.group.items[0]?.difficulty ?? "any") === "any") -
        Number((b.group.items[0]?.difficulty ?? "any") === "any"),
    );
}

export interface Pools {
  questions: QuestionPoolCount[];
  passages: PassagePoolEntry[];
}

/** Why the approved questions and passages in `pools` cannot fill `groups`, or null if they can. */
export function shortfall(groups: PaperBlueprintGroup[], pools: Pools): string | null {
  if (groups.length === 0) return "no paper format";

  const usedPassages = new Set<string>();
  for (const { group } of passageGroupsInPickOrder(groups)) {
    const passage = pools.passages.find((p) => !usedPassages.has(p.passageId) && passageFits(group, p));
    if (!passage) {
      return `not enough approved passages for "${group.title}" (${group.items[0]?.difficulty ?? "any"})`;
    }
    usedPassages.add(passage.passageId);
  }

  const left = pools.questions.map((p) => ({ ...p, left: p.count }));
  for (const slot of slotsInPickOrder(groups)) {
    const entry = left.find(
      (p) =>
        p.left > 0 &&
        slotAccepts(slot, {
          section_id: p.sectionId,
          topic: p.topic,
          question_type: p.questionType,
          difficulty: p.difficulty,
        }),
    );
    if (!entry) {
      const { group, item } = slot;
      return `not enough approved ${group.questionType} questions${
        group.topic ? ` with topic "${group.topic}"` : ""
      } for "${group.title}" (${item.difficulty})`;
    }
    entry.left -= 1;
  }
  return null;
}

/** The format groups a test uses: all of them, or those of one section. */
export function scopeGroups(settings: TestModuleSettings, key: string): PaperBlueprintGroup[] {
  return key === FULL_TEST
    ? settings.blueprint
    : settings.blueprint.filter((g) => g.sectionId === key);
}

/** Time limit of a test. */
export function scopeDuration(settings: TestModuleSettings, key: string): number {
  return key === FULL_TEST
    ? settings.durationMinutes
    : (settings.sectionDurations[key] ?? settings.durationMinutes);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Questions and marks of a set of format groups. A passage counts the questions of the shortest
 * passage that fits it; `varies` says a longer one could be drawn.
 */
export function formatSize(groups: PaperBlueprintGroup[], passages: PassagePoolEntry[]) {
  let questionCount = 0;
  let totalMarks = 0;
  let varies = false;
  for (const group of groups) {
    if (isPassageGroup(group)) {
      const sizes = passages.filter((p) => passageFits(group, p)).map((p) => p.questionCount);
      const fewest = sizes.length ? Math.min(...sizes) : 0;
      varies ||= sizes.some((n) => n !== fewest);
      questionCount += fewest;
      totalMarks += fewest * (group.items[0]?.marks ?? 1);
    } else {
      questionCount += group.items.length;
      totalMarks += group.items.reduce((m, i) => m + i.marks, 0);
    }
  }
  return {
    questionCount,
    totalMarks: round2(totalMarks),
    varies,
    passageCount: groups.filter(isPassageGroup).length,
  };
}

function describe(settings: TestModuleSettings, key: string, name: string): TestScope {
  const groups = scopeGroups(settings, key);
  const size = formatSize(groups, settings.passagePool);
  return {
    key,
    name,
    questionCount: size.questionCount,
    questionCountVaries: size.varies,
    passageCount: size.passageCount,
    totalMarks: size.totalMarks,
    durationMinutes: scopeDuration(settings, key),
    available: shortfall(groups, { questions: settings.questionPool, passages: settings.passagePool }) === null,
  };
}

/**
 * The tests offered for an exam: one per section of the exam, then the full test. The full
 * test is offered only when the format spans more than one section (or has questions open
 * to any section); otherwise it would be the same paper as the one section test.
 */
export function testScopes(settings: TestModuleSettings): TestScope[] {
  const sections = settings.sections.map((s) => describe(settings, s.id, s.name));
  const sectionsInFormat = new Set(settings.blueprint.map((g) => g.sectionId));
  const offersFull = sectionsInFormat.size > 1 || sectionsInFormat.has(null);
  return offersFull ? [...sections, describe(settings, FULL_TEST, "Full test")] : sections;
}
