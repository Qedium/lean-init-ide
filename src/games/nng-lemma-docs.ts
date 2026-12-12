/**
 * 自然数游戏（NNG 改编版）右侧引理图鉴（Inventory）元数据：
 * 提供每条已解锁引理/假设的数学签名与一句话双语解释，供玩家一键点击生成 `rw [lemma]` / `rw [← lemma]`。
 */
import type { LocalizedText } from '../challenges/challenges';
import { LOGIC_LEVELS } from './games-logic';
import { SET_THEORY_LEVELS } from './games-set-theory';
import { NNG_GENERATED_LEMMA_DOCS } from './nng-lemma-docs-data';

export type NngLemmaDoc = {
  readonly name: string;
  readonly sig: string;
  readonly note: LocalizedText;
};

const d = (name: string, sig: string, zh: string, en: string): NngLemmaDoc => ({
  name,
  sig,
  note: { zh, en },
});

export const NNG_LEMMA_DOCS: Readonly<Record<string, NngLemmaDoc>> = {
  ...Object.fromEntries(
    Object.entries(NNG_GENERATED_LEMMA_DOCS).map(([name, doc]) => [
      name,
      { name: doc.name, sig: doc.sig, note: { zh: doc.zh || doc.sig, en: doc.en || doc.sig } },
    ]),
  ),
  h: d(
    'h',
    'y = x + 7',
    '当前假设等式，可用 rw [h] 或 rw [← h] 替换',
    'Local hypothesis equality for rw [h] / rw [← h]',
  ),
  zero_eq: d(
    'zero_eq',
    '0 = zero',
    '把数字 0 与构造子 zero 互换',
    'Convert between numeral 0 and zero',
  ),
  one_eq_succ_zero: d(
    'one_eq_succ_zero',
    '1 = succ 0',
    '把 1 展开成 succ 0',
    'Unfold 1 into succ 0',
  ),
  two_eq_succ_one: d('two_eq_succ_one', '2 = succ 1', '把 2 展开成 succ 1', 'Unfold 2 into succ 1'),
  three_eq_succ_two: d(
    'three_eq_succ_two',
    '3 = succ 2',
    '把 3 展开成 succ 2',
    'Unfold 3 into succ 2',
  ),
  four_eq_succ_three: d(
    'four_eq_succ_three',
    '4 = succ 3',
    '把 4 展开成 succ 3',
    'Unfold 4 into succ 3',
  ),
  add_zero: d('add_zero', 'a + 0 = a', '右侧加 0 消去', 'Simplify adding 0 on the right'),
  add_succ: d(
    'add_succ',
    'a + succ d = succ (a + d)',
    '把加数右边的 succ 提到最外层',
    'Pull succ out from right addend',
  ),
  zero_add: d('zero_add', '0 + n = n', '左侧加 0 消去', 'Simplify adding 0 on the left'),
  succ_add: d(
    'succ_add',
    'succ a + b = succ (a + b)',
    '把加数左边的 succ 提到最外层',
    'Pull succ out from left addend',
  ),
  add_comm: d('add_comm', 'a + b = b + a', '交换加号两边顺序', 'Commute addition'),
  add_assoc: d(
    'add_assoc',
    '(a + b) + c = a + (b + c)',
    '移动加法结合括号（正向向右、←向左）',
    'Reassociate addition parentheses',
  ),
  add_right_comm: d(
    'add_right_comm',
    'a + b + c = a + c + b',
    '直接交换三连加法的后两项',
    'Swap the last two terms of a sum',
  ),
  mul_zero: d('mul_zero', 'a * 0 = 0', '右侧乘 0 归零', 'Multiply by 0 on the right'),
  mul_succ: d(
    'mul_succ',
    'a * succ b = a * b + a',
    '按乘法定义拆开右边的 succ',
    'Expand multiplication by succ',
  ),
  zero_mul: d('zero_mul', '0 * m = 0', '左侧乘 0 归零', 'Multiply by 0 on the left'),
  succ_mul: d(
    'succ_mul',
    'succ a * b = a * b + b',
    '拆开左因子里的 succ',
    'Expand succ on the left of *',
  ),
  mul_comm: d('mul_comm', 'a * b = b * a', '交换乘号两边顺序', 'Commute multiplication'),
  mul_one: d('mul_one', 'm * 1 = m', '右侧乘 1 保持不变', 'Right multiplicative identity'),
  one_mul: d('one_mul', '1 * m = m', '左侧乘 1 保持不变', 'Left multiplicative identity'),
  two_mul: d('two_mul', '2 * m = m + m', '把 2 倍写成自相加', 'Expand 2 * m into m + m'),
  mul_add: d(
    'mul_add',
    'a * (b + c) = a * b + a * c',
    '乘法对加法的左分配律',
    'Left distributivity of * over +',
  ),
  add_mul: d(
    'add_mul',
    '(a + b) * c = a * c + b * c',
    '乘法对加法的右分配律',
    'Right distributivity of * over +',
  ),
  mul_assoc: d(
    'mul_assoc',
    '(a * b) * c = a * (b * c)',
    '移动乘法结合括号',
    'Reassociate multiplication',
  ),
  pow_zero: d('pow_zero', 'a ^ 0 = 1', '任何数的 0 次方等于 1', 'Any number to the 0th power is 1'),
  pow_succ: d(
    'pow_succ',
    'a ^ succ b = a ^ b * a',
    '按乘方定义拆开指数中的 succ',
    'Expand exponent succ step',
  ),
  zero_pow_zero: d(
    'zero_pow_zero',
    '0 ^ 0 = 1',
    '特例：0 的 0 次方为 1',
    '0 ^ 0 = 1 by definition',
  ),
  pow_one: d('pow_one', 'a ^ 1 = a', '一次幂等于自身', 'Power of 1'),
  pow_two: d('pow_two', 'a ^ 2 = a * a', '二次幂等于自乘', 'Square equals self-product'),
  pow_add: d('pow_add', 'a ^ (m + n) = a ^ m * a ^ n', '同底数幂相加法则', 'Exponent addition law'),
  add_sq: d(
    'add_sq',
    '(a + b) ^ 2 = a ^ 2 + 2 * a * b + b ^ 2',
    '二项式完全平方展开公式',
    'Binomial square identity',
  ),
};

const EXTENDED_LEMMA_DOCS: Readonly<Record<string, NngLemmaDoc>> = Object.fromEntries(
  [...SET_THEORY_LEVELS, ...LOGIC_LEVELS].map((level) => {
    const sig = level.statement.zh
      .replace(new RegExp(`^theorem\\s+${level.theoremName}\\s*`), '')
      .trim();
    return [
      level.theoremName,
      {
        name: level.theoremName,
        sig: sig || level.statement.zh,
        note: level.title,
      },
    ];
  }),
);

export const getLemmaDoc = (name: string): NngLemmaDoc =>
  NNG_LEMMA_DOCS[name] ??
  EXTENDED_LEMMA_DOCS[name] ?? {
    name,
    sig: name,
    note: { zh: `点击应用 rw [${name}]`, en: `Click to apply rw [${name}]` },
  };
