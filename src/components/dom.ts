/**
 * DOM 必选节点查询收口：替代散落的 `querySelector(...)!`，
 * 模板结构缺失时直接抛带 selector 信息的明确错误，避免静默空指针。
 */
export const mustQuerySelector = <E extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
  context?: string,
): E => {
  const el = root.querySelector<E>(selector);
  if (!el) {
    const suffix = context ? ` (${context})` : '';
    throw new Error(`Missing required DOM element for selector "${selector}"${suffix}`);
  }
  return el;
};
