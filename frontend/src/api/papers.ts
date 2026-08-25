import { apiClient } from "./client";
import type { Paper, Segment } from "./types";

export async function listPapers(examId: number): Promise<Paper[]> {
  const response = await apiClient.get<Paper[]>(`/exams/${examId}/papers`);
  return response.data;
}

/**
 * Uploads one or more answer crops. Filenames MUST follow the backend's
 * "{student_id}_q{question_number}.ext" convention (e.g. "2021045_q1.jpg")
 * -- that's how the backend knows which student and question each image
 * belongs to. A file that doesn't match returns a 400 with a message
 * explaining the pattern, surfaced via getApiErrorMessage.
 */
export async function uploadAnswerCrops(
  examId: number,
  files: File[],
  onProgress?: (percent: number) => void
): Promise<Segment[]> {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));

  const response = await apiClient.post<Segment[]>(`/exams/${examId}/papers`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    },
  });
  return response.data;
}
