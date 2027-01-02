/**
 * 零依赖品牌类型（Branded Types）：在编译期隔离同为 string 的领域标识符，
 * 避免 LessonSlug、DocUri、DraftKey 在调用点传串。
 */
declare const BRAND_SYMBOL: unique symbol;

export type Brand<T, B extends string> = T & { readonly [BRAND_SYMBOL]: B };

export type LessonSlug = Brand<string, 'LessonSlug'>;
export type DocUri = Brand<string, 'DocUri'>;
export type DraftKey = Brand<string, 'DraftKey'>;

const DRAFT_KEY_PREFIX = 'lean:draft:';
const DOC_URI_PREFIX = 'file:///';
const LESSON_SLUG_PATTERN = /^[^\s/]+$/;

export const isLessonSlug = (value: string): value is LessonSlug =>
  value.length > 0 && LESSON_SLUG_PATTERN.test(value);

export const asLessonSlug = (raw: string): LessonSlug => {
  if (!isLessonSlug(raw)) {
    throw new Error(`Invalid LessonSlug: ${JSON.stringify(raw)}`);
  }
  return raw;
};

export const tryLessonSlug = (raw: string | undefined): LessonSlug | undefined =>
  raw !== undefined && isLessonSlug(raw) ? raw : undefined;

export const isDocUri = (value: string): value is DocUri =>
  value.startsWith(DOC_URI_PREFIX) && value.length > DOC_URI_PREFIX.length;

export const asDocUri = (raw: string): DocUri => {
  if (!isDocUri(raw)) {
    throw new Error(`Invalid DocUri (expected "${DOC_URI_PREFIX}..."): ${JSON.stringify(raw)}`);
  }
  return raw;
};

export const DEFAULT_WORKSPACE_DOC_URI: DocUri = asDocUri('file:///workspace/Main.lean');

export const isDraftKey = (value: string): value is DraftKey =>
  value.startsWith(DRAFT_KEY_PREFIX) && value.length > DRAFT_KEY_PREFIX.length;

export const asDraftKey = (raw: string): DraftKey => {
  if (!isDraftKey(raw)) {
    throw new Error(`Invalid DraftKey (expected "${DRAFT_KEY_PREFIX}..."): ${JSON.stringify(raw)}`);
  }
  return raw;
};
