export interface Question {
  id: string;
  type: "true-false" | "multiple-choice";
  text: string;
  choices: string[];
  correctAnswer: number;
  timeLimit: number;
}

/** A question as players receive it: the answer is never sent to the browser. */
export type PublicQuestion = Omit<Question, "correctAnswer">;

export interface Quiz {
  id: string;
  code?: string;
  admin_code?: string;
  title: string;
  description: string;
  created_by: string;
  created_at: string;
  /** Set client-side by lib/supabase-utils (mapped from created_at). */
  createdAt?: Date | string;
  questions: Question[];
  shuffle_questions: boolean;
  shuffle_choices: boolean;
  deleted_at: string | null;
  is_deleted: boolean;
}

export interface Group {
  id: string;
  quiz_id: string;
  group_name: string;
  members: string[];
  joined_at: string;
  score: number;
  last_activity: string;
  saint_name?: string;
  saint_image?: string;
}

/** Live-game phases driven by the host screen (game_state.phase). */
export type GamePhase = "waiting" | "question" | "result" | "scoreboard" | "final";

export interface GameState {
  quiz_id: string;
  phase?: GamePhase;
  current_question_index: number;
  is_active: boolean;
  started_at: string | null;
  question_start_time: string | null;
  show_results: boolean;
  show_question_only: boolean;
  current_question_time_limit?: number;
  shuffled_questions?: Question[];
}

export interface QuizResponse {
  id: string;
  quiz_id: string;
  group_id: string;
  question_index: number;
  choice_index: number;
  is_correct: boolean;
  time_taken: number;
  created_at: string;
}

export interface LeaderboardEntry {
  groupId: string;
  groupName: string;
  score: number;
  members: string[];
  saintName?: string;
  saintImage?: string;
}

export interface Saint {
  name: string;
  src: string;
}
