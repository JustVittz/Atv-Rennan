export type Importance = 'essencial' | 'importante' | 'recomendado';

export interface SectionItem {
  key: string;
  label: string;
  found: boolean;
  weight: number;
  importance: Importance;
  note: string;
}

export interface StructureItem {
  label: string;
  ok: boolean;
  note: string;
}

export interface ContactInfo {
  email: string | null;
  phone: string | null;
  linkedin: string | null;
  location: boolean;
}

export interface AnalysisStats {
  words: number;
  characters: number;
  bullets: number;
  dateRanges: number;
  quantified: number;
  pages: number;
}

export interface Suggestion {
  title: string;
  body: string;
}

export interface ResumeAnalysis {
  source?: 'ai' | 'heuristic';
  score: number;
  band: string;
  headline: string;
  summary: string;
  sections: SectionItem[];
  structure: StructureItem[];
  contact: ContactInfo;
  strengths: string[];
  improvements: string[];
  keywords: string[];
  stats: AnalysisStats;
  suggestions: Suggestion[];
}

export type Assessment =
  | { verdict: 'aprovado'; analysis: ResumeAnalysis }
  | { verdict: 'recusado'; reason: string };

const IMPORTANCE_LABEL: Record<Importance, string> = {
  essencial: 'Essencial',
  importante: 'Importante',
  recomendado: 'Recomendado',
};

export const importanceLabel = (importance: Importance) => IMPORTANCE_LABEL[importance];
