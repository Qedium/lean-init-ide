/**
 * 真理法庭「先猜真假再证明」预测状态与 sessionStorage 持久化辅助。
 * 所有存储操作均包在 try/catch 中，避免隐私模式或受限环境抛错。
 */
import type { Challenge } from './challenges';

export type PredictionChoice = 'true' | 'false';
export type PredictionStatus = PredictionChoice | 'skipped';
export type PredictionOutcome = 'matched' | 'twist';

export type ChallengePredictionRecord = {
  choice: PredictionStatus;
  outcome: PredictionOutcome | null;
};

/** 每道真理法庭题目独立的 sessionStorage 键名。 */
export const challengePredictionKey = (slug: string): string => `lean:challenge-prediction:${slug}`;

const isPredictionStatus = (value: unknown): value is PredictionStatus =>
  value === 'true' || value === 'false' || value === 'skipped';

const isPredictionOutcome = (value: unknown): value is PredictionOutcome =>
  value === 'matched' || value === 'twist';

/** 从 sessionStorage 安全读取预测记录；缺失、损坏或不可用时返回 null。 */
export const loadChallengePrediction = (slug: string): ChallengePredictionRecord | null => {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(challengePredictionKey(slug));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    if (!isPredictionStatus(record.choice)) return null;
    const outcome = isPredictionOutcome(record.outcome) ? record.outcome : null;
    return { choice: record.choice, outcome };
  } catch {
    return null;
  }
};

/** 将预测记录安全写入 sessionStorage；受限环境下静默忽略。 */
export const saveChallengePrediction = (slug: string, record: ChallengePredictionRecord): void => {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(challengePredictionKey(slug), JSON.stringify(record));
  } catch {
    // 隐私模式或存储受限时忽略写入失败，不影响主流程。
  }
};

/** 清除当前题目的预测记录。 */
export const clearChallengePrediction = (slug: string): void => {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(challengePredictionKey(slug));
  } catch {
    // 隐私模式或存储受限时忽略清除失败。
  }
};

/** 根据题目元数据提取真理法庭命题的真实答案；非真理法庭或未定义时返回 null。 */
export const resolveVerdictTruth = (
  challenge: Pick<Challenge, 'mode' | 'verdict'>,
): PredictionChoice | null => {
  if (challenge.mode !== 'verdict' || !challenge.verdict) return null;
  if (challenge.verdict.correct === 'verdict_true') return 'true';
  if (challenge.verdict.correct === 'verdict_false') return 'false';
  return null;
};

/** 对比用户预测与真实答案，返回命中/反转或 null（跳过/未预测）。 */
export const evaluateChallengePrediction = (
  choice: PredictionStatus | null | undefined,
  actual: PredictionChoice | null,
): PredictionOutcome | null => {
  if (!choice || choice === 'skipped' || !actual) return null;
  return choice === actual ? 'matched' : 'twist';
};
