import type { Locale } from "@/i18n/routing";

export type Role = "student" | "teacher" | "expert" | "admin";

export interface User {
  id: number;
  email: string;
  full_name: string;
  /** В какой роли человек работает сейчас. */
  role: Role;
  locale: Locale;
  /** Настоящая роль администратор: может работать в любой. Приходит только о себе. */
  is_admin?: boolean;
}

export interface Lesson {
  id: number;
  title: string;
  order_index: number;
  language: Locale;
  is_published: boolean;
  can_edit: boolean;
  /** В списке уроков пустая строка, целиком приходит на странице урока. */
  content: string;
}

export interface Group {
  id: number;
  name: string;
  student_count: number;
}

export interface GroupBrief {
  id: number;
  name: string;
}

export interface TextInfo {
  id: number;
  title: string;
  author: string | null;
  genre: string | null;
  year: number | null;
  source: string | null;
  license: string | null;
  visibility: "private" | "group" | "public";
  /** Приходит только владельцу. */
  group_id: number | null;
  status: "new" | "processing" | "ready" | "error";
  is_owner: boolean;
  word_count: number;
  sentence_count: number;
}

export type WordMode = "form" | "lemma";

export interface FrequencyResult {
  total_words: number;
  unique_words: number;
  items: { rank: number; word: string; count: number; per_thousand: number; lemma_known: boolean }[];
}

export interface ConcordanceResult {
  total: number;
  query: string;
  items: { position: number; left: string; word: string; right: string }[];
}

export const posTags = [
  "NOUN", "VERB", "ADJ", "ADV", "PRON", "PROPN", "NUM", "AUX", "PREP", "CONJ", "PART", "INTJ", "SYM", "ABBR",
] as const;

export interface PosResult {
  total_words: number;
  items: { pos: string | null; count: number; percent: number }[];
}

export type AnalysisType = "frequency" | "concordance" | "pos";

export interface AnalysisBrief {
  id: number;
  text_id: number;
  text_title: string;
  type: AnalysisType;
  params: { by?: WordMode; q?: string } | null;
}

export type AnalysisDetails = AnalysisBrief &
  (
    | { type: "frequency"; result: FrequencyResult }
    | { type: "concordance"; result: ConcordanceResult }
    | { type: "pos"; result: PosResult }
  );

export interface GroupDetails extends GroupBrief {
  members: { id: number; full_name: string; email: string }[];
}

export type WorkStatus = "draft" | "submitted" | "reviewed";

export interface AssignmentBrief {
  id: number;
  title: string;
  group_id: number;
  group_name: string;
  due_at: string | null;
  my_status: WorkStatus | null;
  waiting: number;
}

export interface Submission {
  id: number;
  analysis_id: number | null;
  answer: string | null;
  status: WorkStatus;
  score: number | null;
  teacher_comment: string | null;
  submitted_at: string | null;
}

export interface StudentWork extends Submission {
  student_name: string;
}

export interface AssignmentDetails {
  id: number;
  title: string;
  instructions: string;
  group_name: string;
  lesson_id: number | null;
  lesson_title: string | null;
  text_id: number | null;
  text_title: string | null;
  due_at: string | null;
  is_teacher: boolean;
  submission: Submission | null;
}

export interface Term {
  id: number;
  term_tg: string;
  term_ru: string;
  term_en: string | null;
  definition_tg: string | null;
  field: string;
  source: string | null;
  status: "proposed" | "approved" | "returned";
  review_comment: string | null;
}

export interface TermPage {
  total: number;
  fields: string[];
  items: Term[];
}

export interface SpellingRule {
  id: number;
  title: string;
  explanation_tg: string;
  explanation_ru: string | null;
  examples: string | null;
  source: string;
  is_active: boolean;
}

export interface SpellingRuleWithWords extends SpellingRule {
  words: { id: number; wrong_form: string; correct_form: string }[];
}

export interface SpellingSegment {
  text: string;
  issue: { suggestions: string[]; rule: SpellingRule | null } | null;
}

export const aiCategories = ["grammar", "translation", "meaning"] as const;
export type AiCategory = (typeof aiCategories)[number];

export interface AiTask {
  id: number;
  category: AiCategory;
  prompt: string;
  reference_answer: string | null;
  is_approved: boolean;
}

export interface AiNext {
  left: number;
  item: {
    task_id: number;
    token: string;
    category: AiCategory;
    prompt: string;
    reference_answer: string | null;
    answer: string;
  } | null;
}

export interface AiScores {
  wrong: number;
  partial: number;
  right: number;
}

export interface AiModelResult extends AiScores {
  id: number;
  name: string;
  version: string;
  tested_at: string;
  answers: number;
  ratings: number;
  by_category: Partial<Record<AiCategory, AiScores>>;
}

export interface Region {
  id: number;
  name_tg: string;
  name_ru: string;
  latitude: number;
  longitude: number;
  recordings: number;
}

export const ageGroups = ["18-30", "31-50", "51-70", "71+"] as const;

export interface RecordingBrief {
  id: number;
  region_id: number;
  speaker_age_group: (typeof ageGroups)[number] | null;
  status: "draft" | "review" | "published" | "rejected";
}

export interface RecordingDetails extends RecordingBrief {
  transcript: string | null;
  consent_confirmed: boolean;
  is_owner: boolean;
  can_edit_words: boolean;
  words: { id: number; word: string; literary_form: string | null; meaning: string | null }[];
}

export interface ManagedUser extends User {
  is_active: boolean;
}
