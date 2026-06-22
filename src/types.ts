export interface CandidateDate {
  id: string;
  dateTimeStr: string; // 表示用の文字列、例: "2026/06/20 (土) 19:00〜"
  date: string;       // YYYY-MM-DD
  startTime: string;  // HH:MM
  endTime: string;    // HH:MM
}

export type ChoiceType = 'yes' | 'maybe' | 'no';

export interface Response {
  id: string;
  name: string;
  choices: Record<string, ChoiceType>; // [candidateId]: 'yes' | 'maybe' | 'no'
  comment: string;
  updatedAt: string;
}

export interface ScheduleEvent {
  id: string;
  title: string;
  description: string;
  candidates: CandidateDate[];
  responses: Response[];
  finalizedCandidateId: string | null;
  createdAt: string;
}
