import { apiClient } from "./client";
import type { AIGrade, ProcessExamResult, ResultItem, ReviewQueueItem, ReviewSubmitPayload } from "./types";

export async function processExam(examId: number): Promise<ProcessExamResult> {
  const response = await apiClient.post<ProcessExamResult>(`/exams/${examId}/process`);
  return response.data;
}

export async function getReviewQueue(examId: number): Promise<ReviewQueueItem[]> {
  const response = await apiClient.get<ReviewQueueItem[]>(`/exams/${examId}/review`);
  return response.data;
}

export async function submitReview(
  examId: number,
  aiGradeId: number,
  payload: ReviewSubmitPayload
): Promise<AIGrade> {
  const response = await apiClient.post<AIGrade>(`/exams/${examId}/review/${aiGradeId}`, payload);
  return response.data;
}

export async function getResults(examId: number): Promise<ResultItem[]> {
  const response = await apiClient.get<ResultItem[]>(`/exams/${examId}/results`);
  return response.data;
}
