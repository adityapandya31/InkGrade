import { apiClient } from "./client";
import type { Exam, QuestionInput } from "./types";

export async function listExams(): Promise<Exam[]> {
  const response = await apiClient.get<Exam[]>("/exams");
  return response.data;
}

export async function getExam(examId: number): Promise<Exam> {
  const response = await apiClient.get<Exam>(`/exams/${examId}`);
  return response.data;
}

export async function createExam(title: string, questions: QuestionInput[]): Promise<Exam> {
  const response = await apiClient.post<Exam>("/exams", { title, questions });
  return response.data;
}

export async function assignTA(examId: number, taEmail: string): Promise<{ detail: string }> {
  const response = await apiClient.post<{ detail: string }>(`/exams/${examId}/assignments`, {
    ta_email: taEmail,
  });
  return response.data;
}
