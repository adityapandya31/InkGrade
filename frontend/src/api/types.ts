// These mirror app/schemas.py on the backend field-for-field. Keeping
// them in one file makes it easy to spot drift if the backend's
// response shapes ever change -- update here, TypeScript will flag
// every place that breaks.

export type UserRole = "instructor" | "ta";

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface Token {
  access_token: string;
  token_type: string;
}

export interface QuestionInput {
  number: number;
  max_points: number;
  rubric_criteria: string;
}

export interface Question extends QuestionInput {
  id: number;
}

export type ExamStatus = "draft" | "active" | "closed";

export interface Exam {
  id: number;
  title: string;
  status: ExamStatus;
  instructor_id: number;
  created_at: string;
  questions: Question[];
}

export type PaperStatus = "uploaded" | "processing" | "graded" | "reviewed";

export interface Paper {
  id: number;
  exam_id: number;
  student_identifier: string;
  scan_path: string | null;
  status: PaperStatus;
  created_at: string;
}

export interface AIGrade {
  id: number;
  awarded_points: number;
  justification: string;
  plagiarism_flag: boolean;
}

export interface Segment {
  id: number;
  paper_id: number;
  question_id: number;
  crop_image_path: string | null;
  transcribed_text: string | null;
  ai_grade: AIGrade | null;
}

export interface ProcessExamResult {
  segments_processed: number;
  graded: number;
  needs_manual_review: number;
  errors: string[];
}

export interface ReviewQueueItem {
  segment_id: number;
  ai_grade_id: number;
  student_identifier: string;
  question_number: number;
  max_points: number;
  rubric_criteria: string;
  transcribed_text: string | null;
  crop_image_path: string | null;
  awarded_points: number;
  justification: string;
  plagiarism_flag: boolean;
}

export type ReviewAction = "approved" | "overridden";

export interface ReviewSubmitPayload {
  final_points: number;
  action: ReviewAction;
  comment?: string | null;
}

export interface ResultItem {
  segment_id: number;
  student_identifier: string;
  question_number: number;
  max_points: number;
  transcribed_text: string | null;
  crop_image_path: string | null;
  ai_awarded_points: number;
  final_points: number;
  action: ReviewAction;
  reviewed_at: string;
  comment?: string | null;
}
