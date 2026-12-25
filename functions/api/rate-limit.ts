/**
 * 固定窗口限流器：给没有 WAF 规则的端点做兜底。
 *
 * 状态只存在当前 isolate 的内存里，跨 isolate / 跨数据中心不共享，也随实例回收清零。
 * 它能挡住单 IP 的持续灌水，但对分布式来源只是降低而非消除风险——定位是「尽力而为」，
 * 真正的边界仍应放在 Cloudflare 规则上。
 */

export type RateLimiterOptions = {
  /** 单个 key（通常是客户端 IP）在窗口内允许的请求数。 */
  perKeyLimit: number;
  /** 当前 isolate 在窗口内允许的总请求数，防止大量来源同时打满。 */
  globalLimit: number;
  windowMs: number;
  /** 最多记忆多少个 key；超过后先清过期项，仍满则按插入顺序淘汰最旧键。 */
  maxKeys: number;
};

export type RateLimiter = {
  /** key 缺失时跳过单 IP 限流，但仍受全局限流约束。 */
  allow(key: string | null | undefined, now?: number): boolean;
};

export const createRateLimiter = (options: RateLimiterOptions): RateLimiter => {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  let global = { count: 0, resetAt: 0 };

  const prune = (now: number): void => {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
    // 仍然满说明都是活跃 key：按插入顺序淘汰最旧条目，避免 buckets.clear() 一次性清空所有限流计数。
    while (buckets.size >= options.maxKeys) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
  };

  return {
    allow(key, now = Date.now()) {
      if (global.resetAt <= now) global = { count: 0, resetAt: now + options.windowMs };

      if (!key) {
        if (global.count >= options.globalLimit) return false;
        global.count += 1;
        return true;
      }

      // 先检查单 key 是否超限：被单 key 限额挡下的请求不消耗全局额度。
      const existing = buckets.get(key);
      if (existing && existing.resetAt > now && existing.count >= options.perKeyLimit) {
        return false;
      }

      // 再检查全局额度：全局已满时不写入或递增单 key 计数，避免误伤正常用户或刷爆 buckets。
      if (global.count >= options.globalLimit) return false;

      if (!existing || existing.resetAt <= now) {
        if (existing) buckets.delete(key);
        if (buckets.size >= options.maxKeys) prune(now);
        buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      } else {
        existing.count += 1;
      }

      global.count += 1;
      return true;
    },
  };
};
