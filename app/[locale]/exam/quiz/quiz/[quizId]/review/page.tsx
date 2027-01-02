import QuizReviewPage from "@/components/quiz/QuizReviewPage";

export default async function Page({ params }: { params: Promise<{ quizId: string }> }) {
  return <QuizReviewPage quizId={(await params).quizId} />;
}
