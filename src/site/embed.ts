/**
 * 极简嵌入模式判定：`?embed=1` 时隐藏站点导航、页脚与课程目录，
 * 只保留编辑器与 Goal 面板，方便博客或教案用 `<iframe>` 直接嵌入。
 */
const TRUTHY = new Set(['1', 'true', 'yes', 'on']);

/** 解析查询串里的 embed 参数；`?embed`、`?embed=1`、`?embed=true` 均视为开启。 */
export const isEmbedRequest = (search: string): boolean => {
  const params = new URLSearchParams(search);
  if (!params.has('embed')) return false;
  const value = (params.get('embed') ?? '').trim().toLowerCase();
  return value === '' || TRUTHY.has(value);
};
