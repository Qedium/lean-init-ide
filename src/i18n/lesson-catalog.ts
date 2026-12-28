import type { LocalizedText } from './core/types';
import type { LessonTrack } from './types';

export type LessonCatalogEntry = {
  slug: string;
  track: LessonTrack;
  title: LocalizedText;
};

/** 轻量课程索引：供首页直达内链与路由预渲染枚举路径，避免下载整套课程正文。 */
export const LESSON_CATALOG: readonly LessonCatalogEntry[] = [
  {
    slug: 'what-is-lean',
    track: 'intro',
    title: { zh: '会做数学题的编译器', en: 'What Is Lean 4? A compiler that does math' },
  },
  {
    slug: 'first-proof',
    track: 'intro',
    title: { zh: '你的第一个零漏洞证明', en: 'Your first leak-proof proof' },
  },
  {
    slug: 'implication',
    track: 'intro',
    title: { zh: '写一个 if…then… 风格的证明函数', en: 'Write an if…then… proof function' },
  },
  {
    slug: 'connectives',
    track: 'intro',
    title: { zh: '打包与拆包：同时满足（∧）和二选一（∨）', en: 'Pack and unpack: ∧ and ∨' },
  },
  {
    slug: 'induction',
    track: 'intro',
    title: {
      zh: '多米诺骨牌：数学归纳法入门',
      en: 'Mathematical induction: the domino principle',
    },
  },
  {
    slug: 'rewrite',
    track: 'intro',
    title: { zh: '等量代换：rw 怎么把目标越变越短', en: 'Substitution: how rw shortens the goal' },
  },
  {
    slug: 'simp',
    track: 'intro',
    title: {
      zh: '按规则化简：交给 simp 把目标化到最简',
      en: 'Simplify by rules: let simp reduce the goal',
    },
  },
  {
    slug: 'quantifiers',
    track: 'intro',
    title: { zh: '全称 ∀ 和存在 ∃', en: '∀ takes an argument, ∃ provides a witness' },
  },
  {
    slug: 'list-structure',
    track: 'intro',
    title: { zh: '自己造数据结构：链表和结构体', en: 'Build your own data structure' },
  },
  {
    slug: 'math-proof-style',
    track: 'math',
    title: { zh: '中文草稿纸怎么一行行翻译成 Lean', en: 'Translating a paper draft into Lean' },
  },
  {
    slug: 'math-divisibility',
    track: 'math',
    title: { zh: '整除不是除法，而是能写成乘法', en: 'Divisibility is multiplication in disguise' },
  },
  {
    slug: 'math-parity',
    track: 'math',
    title: { zh: '奇数偶数的第一道完整证明', en: 'Your first complete parity proof' },
  },
  {
    slug: 'math-gcd',
    track: 'math',
    title: { zh: '用逻辑描述最大公约数', en: 'Specifying the greatest common divisor' },
  },
  {
    slug: 'math-primes',
    track: 'math',
    title: { zh: '反证法与素数证明', en: 'Proof by contradiction, with primes' },
  },
  {
    slug: 'math-sets',
    track: 'math',
    title: {
      zh: '集合其实就是返回 Prop 的判断函数',
      en: 'A set is just a function returning Prop',
    },
  },
  {
    slug: 'math-functions',
    track: 'math',
    title: { zh: '单射、满射与双射', en: 'Injective, surjective, and bijective functions' },
  },
  {
    slug: 'math-relations',
    track: 'math',
    title: {
      zh: '等价关系：给数据分类的三大铁律',
      en: 'Equivalence relations: three rules for sorting',
    },
  },
  {
    slug: 'math-strong-induction',
    track: 'math',
    title: { zh: '强归纳：借用前面所有步', en: 'Strong induction: borrow every earlier step' },
  },
  {
    slug: 'code-sorting',
    track: 'math',
    title: { zh: '用数学证明插入排序永远不会排错', en: 'Prove insertion sort never sorts wrong' },
  },
  {
    slug: 'code-sum',
    track: 'math',
    title: {
      zh: '两段数组拼起来求和为什么一定相等',
      en: 'Why concatenating two lists preserves sums',
    },
  },
  {
    slug: 'math-axioms',
    track: 'math',
    title: {
      zh: '作弊检测器：sorry 和 #print axioms',
      en: 'The cheat detector: sorry and #print axioms',
    },
  },
  {
    slug: 'math-mathlib',
    track: 'math',
    title: { zh: '从浏览器沙盒走进真实 Mathlib 生态', en: 'From the browser sandbox to Mathlib' },
  },
  {
    slug: 'eng-hashmap',
    track: 'eng',
    title: {
      zh: 'HashMap 的编译期存在性证明',
      en: 'No more KeyNotFound: compile-time HashMap membership',
    },
  },
  {
    slug: 'eng-bitvec',
    track: 'eng',
    title: {
      zh: '位运算与整数溢出防线：BitVec 与 UInt64',
      en: 'Bit operations and overflow guards: BitVec & UInt64',
    },
  },
  {
    slug: 'eng-rbmap',
    track: 'eng',
    title: { zh: '有序树 TreeMap 实战', en: 'Not a toy list: ordered TreeMap in practice' },
  },
  {
    slug: 'eng-array-bounds',
    track: 'eng',
    title: {
      zh: '消除数组越界：把 i < arr.size 写进签名',
      en: 'Prevent out-of-bounds: i < arr.size in signatures',
    },
  },
  {
    slug: 'eng-state-machine',
    track: 'eng',
    title: { zh: '状态机与账本守恒验证', en: 'State machines and ledger conservation' },
  },
];
