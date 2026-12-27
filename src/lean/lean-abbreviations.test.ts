import { describe, expect, it } from 'vitest';
import {
  LEAN_ABBREVIATIONS,
  QUICK_SYMBOLS,
  abbreviationSuggestions,
  findAbbreviationQuery,
  matchAbbreviation,
} from './lean-abbreviations';

describe('LEAN_ABBREVIATIONS', () => {
  it('所有缩写都有非空符号，键不带反斜杠', () => {
    for (const [key, symbol] of Object.entries(LEAN_ABBREVIATIONS)) {
      expect(key.startsWith('\\')).toBe(false);
      expect(symbol.length).toBeGreaterThan(0);
    }
  });
});

describe('matchAbbreviation', () => {
  it('匹配行尾缩写并给出替换起点', () => {
    expect(matchAbbreviation('example : 1 \\to', 16)).toEqual({
      startColumn: 13,
      symbol: '→',
    });
    expect(matchAbbreviation('\\forall', 8)).toEqual({ startColumn: 1, symbol: '∀' });
    expect(matchAbbreviation('\\langle', 8)).toEqual({ startColumn: 1, symbol: '⟨' });
  });

  it('支持 \\< 与 \\> 括号缩写', () => {
    expect(matchAbbreviation('\\<', 3)).toEqual({ startColumn: 1, symbol: '⟨' });
    expect(matchAbbreviation('\\>', 3)).toEqual({ startColumn: 1, symbol: '⟩' });
  });

  it('区分大小写', () => {
    expect(matchAbbreviation('\\gamma', 7)?.symbol).toBe('γ');
    expect(matchAbbreviation('\\Gamma', 7)?.symbol).toBe('Γ');
  });

  it('支持黑板粗体数系缩写', () => {
    expect(matchAbbreviation('\\N', 3)).toEqual({ startColumn: 1, symbol: 'ℕ' });
    expect(matchAbbreviation('\\Nat', 5)).toEqual({ startColumn: 1, symbol: 'ℕ' });
    expect(matchAbbreviation('\\Z', 3)).toEqual({ startColumn: 1, symbol: 'ℤ' });
    expect(matchAbbreviation('\\Q', 3)).toEqual({ startColumn: 1, symbol: 'ℚ' });
    expect(matchAbbreviation('\\R', 3)).toEqual({ startColumn: 1, symbol: 'ℝ' });
    expect(matchAbbreviation('\\C', 3)).toEqual({ startColumn: 1, symbol: 'ℂ' });
  });

  it('忽略 Object.prototype 继承属性名，避免返回原型方法', () => {
    expect(matchAbbreviation('\\constructor', 13)).toBeNull();
    expect(matchAbbreviation('\\toString', 10)).toBeNull();
    expect(matchAbbreviation('\\valueOf', 9)).toBeNull();
    expect(matchAbbreviation('\\hasOwnProperty', 16)).toBeNull();
  });

  it('忽略不认识的缩写、正文中的缩写和行尾空格', () => {
    expect(matchAbbreviation('\\foo', 5)).toBeNull();
    expect(matchAbbreviation('x \\to y', 8)).toBeNull();
    expect(matchAbbreviation('\\to ', 5)).toBeNull();
  });

  it('按连续反斜杠奇偶性区分转义反斜杠与数学缩写', () => {
    expect(matchAbbreviation('\\\\to', 5)).toBeNull();
    expect(matchAbbreviation('"\\\\to', 6)).toBeNull();
    expect(matchAbbreviation('\\\\\\to', 6)).toEqual({ startColumn: 3, symbol: '→' });
  });
});

describe('findAbbreviationQuery', () => {
  it('光标在反斜杠后时进入候选模式', () => {
    expect(findAbbreviationQuery('', 1)).toBeNull();
    expect(findAbbreviationQuery('\\', 2)).toEqual({ startColumn: 1, query: '' });
    expect(findAbbreviationQuery('x \\for', 7)).toEqual({ startColumn: 3, query: 'for' });
    expect(findAbbreviationQuery('\\<', 3)).toEqual({ startColumn: 1, query: '<' });
  });

  it('只认行尾且不跨过空格', () => {
    expect(findAbbreviationQuery('x \\to y', 8)).toBeNull();
    expect(findAbbreviationQuery('\\to ', 5)).toBeNull();
  });

  it('偶数个连续反斜杠不触发候选，奇数个仅替换最后一个反斜杠及其前缀', () => {
    expect(findAbbreviationQuery('\\\\', 3)).toBeNull();
    expect(findAbbreviationQuery('\\\\for', 6)).toBeNull();
    expect(findAbbreviationQuery('\\\\\\', 4)).toEqual({ startColumn: 3, query: '' });
    expect(findAbbreviationQuery('\\\\\\for', 7)).toEqual({ startColumn: 3, query: 'for' });
  });
});

describe('abbreviationSuggestions', () => {
  it('空前缀返回整张表，常用符号保持表内顺序', () => {
    const all = abbreviationSuggestions('');
    expect(all.length).toBe(Object.keys(LEAN_ABBREVIATIONS).length);
    expect(all[0]).toEqual({ name: 'to', symbol: '→' });
    expect(abbreviationSuggestions('to')[0]).toEqual({ name: 'to', symbol: '→' });
  });

  it('按前缀筛选并保留大小写', () => {
    expect(abbreviationSuggestions('Ga')).toEqual([{ name: 'Gamma', symbol: 'Γ' }]);
    expect(abbreviationSuggestions('zzz')).toEqual([]);
  });
});

describe('QUICK_SYMBOLS', () => {
  it('每项均与 LEAN_ABBREVIATIONS 完全一致', () => {
    expect(QUICK_SYMBOLS.length).toBeGreaterThan(10);
    for (const item of QUICK_SYMBOLS) {
      expect(LEAN_ABBREVIATIONS[item.abbr]).toBe(item.symbol);
    }
  });

  it('包含 ℕ 快捷符号', () => {
    expect(QUICK_SYMBOLS).toContainEqual({ symbol: 'ℕ', abbr: 'N' });
  });
});
