// Correction score from OCR grading: correct answers x points per question.
// points_per_question now lives on the Template (assignment-level, set once
// by the editor) — the backend joins it in as `template_points_per_question`.
export function correctionPoints(attempt) {
  if (!attempt.grading || attempt.template_points_per_question == null) return null;
  const correct = attempt.grading.filter((r) => r.correct).length;
  return correct * Number(attempt.template_points_per_question);
}

// Total score: prefer the server-computed `calculated_final_score` (stored
// whenever a teacher saves a score — now the source of truth), falling back
// to a live client-side sum for the pre-save preview.
export function totalScore(attempt) {
  if (attempt.calculated_final_score != null) return Number(attempt.calculated_final_score);
  const parts = [
    correctionPoints(attempt),
    attempt.awarded_time_points, attempt.awarded_neatness_points,
    attempt.awarded_completion_points, attempt.awarded_perfect_bonus,
  ];
  if (parts.some((p) => p === null || p === undefined)) return null;
  return parts.reduce((sum, p) => sum + Number(p), 0);
}

// "HH:MM:SS" -> seconds (null if missing/unparseable). Mirrors the backend's
// version in attempts.routes.js — kept separate since frontend/backend are
// separate repos with no shared module.
function timeToSeconds(t) {
  if (!t) return null;
  const parts = String(t).split(":").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [h, m, s] = parts;
  return h * 3600 + m * 60 + s;
}

// Time points: +15 at/under target time, -15 at/over 3x target time, a
// single straight line between (crosses 0 at 2x target time).
export function computeTimePoints(timeTakenStr, targetTimeStr) {
  const taken = timeToSeconds(timeTakenStr);
  const target = timeToSeconds(targetTimeStr);
  if (taken == null || target == null || target <= 0) return null;
  if (taken <= target) return 15;
  if (taken >= 3 * target) return -15;
  return 15 - (15 * (taken - target)) / target;
}

// Completion points: 5 if every question was attempted, else 0.
export function computeCompletionPoints(attemptedCount, totalQuestions) {
  if (!totalQuestions) return 0;
  return attemptedCount === totalQuestions ? 5 : 0;
}

// Perfect bonus: 5 if every question was attempted AND correct, else 0.
export function computePerfectBonus(correctCount, totalQuestions) {
  if (!totalQuestions) return 0;
  return correctCount === totalQuestions ? 5 : 0;
}
