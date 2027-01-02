import { describe, expect, it, vi } from 'vitest';
import { LEAN_LANGUAGE_ID, registerLean } from './lean-language';

type MonacoStub = Parameters<typeof registerLean>[0];

type MonarchAction =
  | string
  | {
      cases: Record<string, string>;
    };

type MonarchRule = [RegExp, MonarchAction] | [RegExp, MonarchAction, string];

type MonarchProvider = {
  defaultToken: string;
  tokenPostfix: string;
  keywords: string[];
  tactics: string[];
  operators: string[];
  tokenizer: Record<string, MonarchRule[]>;
};

type Token = {
  value: string;
  type: string;
};

const createMonaco = (existing: string[] = []) => {
  const register = vi.fn();
  const setLanguageConfiguration = vi.fn();
  const setMonarchTokensProvider = vi.fn();

  const monaco = {
    languages: {
      getLanguages: () => existing.map((id) => ({ id })),
      register,
      setLanguageConfiguration,
      setMonarchTokensProvider,
    },
  } as unknown as MonacoStub;

  return { monaco, register, setLanguageConfiguration, setMonarchTokensProvider };
};

const getMonarchProvider = (): MonarchProvider => {
  const { monaco, setMonarchTokensProvider } = createMonaco();
  registerLean(monaco);
  return setMonarchTokensProvider.mock.calls[0]?.[1] as MonarchProvider;
};

const resolveAction = (action: MonarchAction, text: string, provider: MonarchProvider): string => {
  if (typeof action === 'string') return action;
  if (provider.keywords.includes(text) && action.cases['@keywords']) {
    return action.cases['@keywords'];
  }
  if (provider.tactics.includes(text) && action.cases['@tactics']) {
    return action.cases['@tactics'];
  }
  return action.cases['@default'] ?? provider.defaultToken;
};

/**
 * 轻量 Monarch 状态机执行器：按规则声明顺序使用 sticky 正则（`y`）逐字符分词，
 * 支持 `@push`、`@pop` 与 `@<state>` 跨行状态栈，便于在无浏览器环境下回归词法契约。
 */
const tokenizeLines = (provider: MonarchProvider, lines: string[]): Token[][] => {
  const stack = ['root'];
  return lines.map((line) => {
    const tokens: Token[] = [];
    let pos = 0;

    while (pos < line.length) {
      const stateName = stack[stack.length - 1] ?? 'root';
      const rules = provider.tokenizer[stateName] ?? [];
      let matched = false;

      for (const rule of rules) {
        const [pattern, action, nextState] = rule;
        const flags = pattern.flags.includes('y') ? pattern.flags : `${pattern.flags}y`;
        const sticky = new RegExp(pattern.source, flags);
        sticky.lastIndex = pos;
        const match = sticky.exec(line);
        if (!match || match[0].length === 0) continue;

        const value = match[0];
        tokens.push({ value, type: resolveAction(action, value, provider) });
        pos += value.length;

        if (nextState === '@push') {
          stack.push(stateName);
        } else if (nextState === '@pop') {
          if (stack.length > 1) stack.pop();
        } else if (nextState?.startsWith('@')) {
          stack.push(nextState.slice(1));
        }

        matched = true;
        break;
      }

      if (!matched) {
        tokens.push({ value: line[pos]!, type: provider.defaultToken });
        pos += 1;
      }
    }

    return tokens;
  });
};

describe('LEAN_LANGUAGE_ID', () => {
  it('语言 id 稳定为 lean4，供 Monaco 模型与语言配置绑定', () => {
    expect(LEAN_LANGUAGE_ID).toBe('lean4');
  });
});

describe('registerLean 语言注册与配置', () => {
  it('已注册 lean4 时直接返回，不重复调用注册与配置接口', () => {
    const { monaco, register, setLanguageConfiguration, setMonarchTokensProvider } = createMonaco([
      LEAN_LANGUAGE_ID,
    ]);

    registerLean(monaco);

    expect(register).not.toHaveBeenCalled();
    expect(setLanguageConfiguration).not.toHaveBeenCalled();
    expect(setMonarchTokensProvider).not.toHaveBeenCalled();
  });

  it('仅存在其他语言时仍注册 lean4，并声明 .lean 扩展名与别名', () => {
    const { monaco, register, setLanguageConfiguration, setMonarchTokensProvider } = createMonaco([
      'typescript',
    ]);

    registerLean(monaco);

    expect(register).toHaveBeenCalledWith({
      id: LEAN_LANGUAGE_ID,
      extensions: ['.lean'],
      aliases: ['Lean 4', 'lean'],
    });
    expect(setLanguageConfiguration).toHaveBeenCalledTimes(1);
    expect(setLanguageConfiguration.mock.calls[0]?.[0]).toBe(LEAN_LANGUAGE_ID);
    expect(setMonarchTokensProvider).toHaveBeenCalledTimes(1);
    expect(setMonarchTokensProvider.mock.calls[0]?.[0]).toBe(LEAN_LANGUAGE_ID);
  });

  it('语言配置绑定行/块注释、Unicode 括号、自动闭合与环绕配对', () => {
    const { monaco, setLanguageConfiguration } = createMonaco();

    registerLean(monaco);

    const config = setLanguageConfiguration.mock.calls[0]?.[1] as {
      comments: { lineComment: string; blockComment: [string, string] };
      brackets: Array<[string, string]>;
      autoClosingPairs: Array<{ open: string; close: string; notIn?: string[] }>;
      surroundingPairs: Array<{ open: string; close: string }>;
    };

    expect(config.comments.lineComment).toBe('--');
    expect(config.comments.blockComment).toEqual(['/-', '-/']);
    expect(config.brackets).toEqual([
      ['(', ')'],
      ['[', ']'],
      ['{', '}'],
      ['⟨', '⟩'],
    ]);
    expect(config.autoClosingPairs).toContainEqual({ open: '⟨', close: '⟩' });
    expect(config.autoClosingPairs).toContainEqual({
      open: '"',
      close: '"',
      notIn: ['string'],
    });
    expect(config.surroundingPairs).toContainEqual({ open: '⟨', close: '⟩' });
    expect(config.surroundingPairs).toContainEqual({ open: '"', close: '"' });
  });
});

describe('registerLean Monarch 词法元数据与规则优先级', () => {
  it('声明 defaultToken、tokenPostfix、核心关键字、tactic 与三种词法状态', () => {
    const provider = getMonarchProvider();

    expect(provider.defaultToken).toBe('');
    expect(provider.tokenPostfix).toBe('.lean');
    for (const keyword of ['theorem', 'lemma', 'def', 'inductive', 'by', 'Type', 'Prop', 'Sort']) {
      expect(provider.keywords).toContain(keyword);
    }
    for (const tactic of ['grind', 'omega', 'simp_all', 'simp', 'rw', 'induction', 'linarith']) {
      expect(provider.tactics).toContain(tactic);
    }
    expect(Object.keys(provider.tokenizer)).toEqual(
      expect.arrayContaining(['root', 'comment', 'rawstring']),
    );
  });

  it('括号与 Unicode 运算符规则优先于 identifier 匹配', () => {
    const provider = getMonarchProvider();
    const root = provider.tokenizer.root!;
    const bracketsIdx = root.findIndex(([, token]) => token === '@brackets');
    const unicodeOpIdx = root.findIndex(
      ([re, token]) => token === 'operator' && re.test('→') && re.test('∀'),
    );
    const identIdx = root.findIndex(([, token]) => typeof token === 'object' && token !== null);

    expect(bracketsIdx).toBeGreaterThanOrEqual(0);
    expect(unicodeOpIdx).toBeGreaterThanOrEqual(0);
    expect(identIdx).toBeGreaterThan(bracketsIdx);
    expect(identIdx).toBeGreaterThan(unicodeOpIdx);

    const bracketsRe = root[bracketsIdx]![0];
    for (const bracket of ['(', ')', '[', ']', '{', '}', '⟨', '⟩']) {
      expect(bracketsRe.test(bracket), bracket).toBe(true);
    }

    const identRe = root[identIdx]![0];
    expect(identRe.test('⟨')).toBe(false);
    expect(identRe.test('→')).toBe(false);
    expect(identRe.test('α')).toBe(true);
    expect(identRe.test('ℕ')).toBe(true);
  });
});

describe('registerLean Monarch 关键字、策略与标识符分词', () => {
  it('区分核心关键字、Lean 4.36 策略（grind/omega/simp_all）与普通/Unicode 标识符', () => {
    const provider = getMonarchProvider();
    const [tokens] = tokenizeLines(provider, [
      'theorem foo (α : Type) (h₁ : ℕ) : True := by grind; omega; simp_all',
    ]);

    const nonWhite = tokens!.filter((token) => token.type !== 'white');
    expect(nonWhite).toEqual([
      { value: 'theorem', type: 'keyword' },
      { value: 'foo', type: 'identifier' },
      { value: '(', type: '@brackets' },
      { value: 'α', type: 'identifier' },
      { value: ':', type: 'operator' },
      { value: 'Type', type: 'keyword' },
      { value: ')', type: '@brackets' },
      { value: '(', type: '@brackets' },
      { value: 'h₁', type: 'identifier' },
      { value: ':', type: 'operator' },
      { value: 'ℕ', type: 'identifier' },
      { value: ')', type: '@brackets' },
      { value: ':', type: 'operator' },
      { value: 'True', type: 'identifier' },
      { value: ':=', type: 'operator' },
      { value: 'by', type: 'keyword' },
      { value: 'grind', type: 'keyword.control' },
      { value: ';', type: 'delimiter' },
      { value: 'omega', type: 'keyword.control' },
      { value: ';', type: 'delimiter' },
      { value: 'simp_all', type: 'keyword.control' },
    ]);
  });

  it('带后缀或前缀的标识符与中文、撇号、问号/感叹号标识符保持为 identifier', () => {
    const provider = getMonarchProvider();
    const [tokens] = tokenizeLines(provider, [
      "grind_aux omega2 simp_all_extra theorem_name f' isEmpty? panic! 变量",
    ]);

    expect(tokens!.filter((token) => token.type !== 'white')).toEqual([
      { value: 'grind_aux', type: 'identifier' },
      { value: 'omega2', type: 'identifier' },
      { value: 'simp_all_extra', type: 'identifier' },
      { value: 'theorem_name', type: 'identifier' },
      { value: "f'", type: 'identifier' },
      { value: 'isEmpty?', type: 'identifier' },
      { value: 'panic!', type: 'identifier' },
      { value: '变量', type: 'identifier' },
    ]);
  });
});

describe('registerLean Monarch 注释分词', () => {
  it('行注释仅覆盖当行末尾，下一行恢复 root 状态', () => {
    const provider = getMonarchProvider();
    const [line1, line2] = tokenizeLines(provider, [
      'def x := 1 -- grind omega',
      'theorem t := by',
    ]);

    expect(line1!.filter((token) => token.type !== 'white')).toEqual([
      { value: 'def', type: 'keyword' },
      { value: 'x', type: 'identifier' },
      { value: ':=', type: 'operator' },
      { value: '1', type: 'number' },
      { value: '-- grind omega', type: 'comment' },
    ]);
    expect(line2!.filter((token) => token.type !== 'white')).toEqual([
      { value: 'theorem', type: 'keyword' },
      { value: 't', type: 'identifier' },
      { value: ':=', type: 'operator' },
      { value: 'by', type: 'keyword' },
    ]);
  });

  it('嵌套块注释跨行正确维护 push/pop 深度，并在内部包含 / 与 - 时保持注释状态', () => {
    const provider = getMonarchProvider();
    const lines = tokenizeLines(provider, [
      '/- outer a / b - c',
      '  /- inner /- deepest -/ still inner -/',
      '  still outer -/ def ok := 42',
    ]);

    expect(lines[0]!.every((token) => token.type === 'comment')).toBe(true);
    expect(lines[1]!.every((token) => token.type === 'comment')).toBe(true);

    const lastNonWhite = lines[2]!.filter((token) => token.type !== 'white');
    expect(lastNonWhite.slice(-4)).toEqual([
      { value: 'def', type: 'keyword' },
      { value: 'ok', type: 'identifier' },
      { value: ':=', type: 'operator' },
      { value: '42', type: 'number' },
    ]);
    expect(lastNonWhite.slice(0, -4).every((token) => token.type === 'comment')).toBe(true);
  });

  it('未闭合块注释使后续行持续处于 comment 状态', () => {
    const provider = getMonarchProvider();
    const lines = tokenizeLines(provider, ['/- outer /- inner -/', 'theorem shouldBeComment := 1']);

    expect(lines[0]!.every((token) => token.type === 'comment')).toBe(true);
    expect(lines[1]!.every((token) => token.type === 'comment')).toBe(true);
  });
});

describe('registerLean Monarch 字符串与转义分词', () => {
  it('双引号字符串完整保留转义引号、反斜杠与注释定界符', () => {
    const provider = getMonarchProvider();
    const [tokens] = tokenizeLines(provider, ['def s := "a \\"b\\" -- /- \\\\ c" def t := 1']);

    expect(tokens!.filter((token) => token.type !== 'white')).toEqual([
      { value: 'def', type: 'keyword' },
      { value: 's', type: 'identifier' },
      { value: ':=', type: 'operator' },
      { value: '"a \\"b\\" -- /- \\\\ c"', type: 'string' },
      { value: 'def', type: 'keyword' },
      { value: 't', type: 'identifier' },
      { value: ':=', type: 'operator' },
      { value: '1', type: 'number' },
    ]);
  });

  it('字符字面量与转义字符分词为 string.char', () => {
    const provider = getMonarchProvider();
    const [tokens] = tokenizeLines(provider, ["'a' '\\n' '\\'' '\\\\'"]);

    expect(tokens!.filter((token) => token.type !== 'white')).toEqual([
      { value: "'a'", type: 'string.char' },
      { value: "'\\n'", type: 'string.char' },
      { value: "'\\''", type: 'string.char' },
      { value: "'\\\\'", type: 'string.char' },
    ]);
  });

  it('原始字符串 r#"..."# 跨行保持 string 状态并在 "# 处退出回 root', () => {
    const provider = getMonarchProvider();
    const [line1, line2] = tokenizeLines(provider, ['def raw := r#"line1 " /- ', 'end"# omega']);

    const line1NonWhite = line1!.filter((token) => token.type !== 'white');
    expect(line1NonWhite.slice(0, 3)).toEqual([
      { value: 'def', type: 'keyword' },
      { value: 'raw', type: 'identifier' },
      { value: ':=', type: 'operator' },
    ]);
    expect(line1NonWhite.slice(3).every((token) => token.type === 'string')).toBe(true);

    const line2NonWhite = line2!.filter((token) => token.type !== 'white');
    expect(line2NonWhite.at(-1)).toEqual({ value: 'omega', type: 'keyword.control' });
    expect(line2NonWhite.slice(0, -1).every((token) => token.type === 'string')).toBe(true);
  });
});

describe('registerLean Monarch 数字、Unicode 运算符与尖括号边界', () => {
  it('Unicode 运算符在紧凑表达式中正确切分且不并入相邻标识符', () => {
    const provider = getMonarchProvider();
    const [tokens] = tokenizeLines(provider, ['∀x,x→y↔z∧p∨¬q≤r≥s≠t∘u∈v∉w⊆a∪b∩c⊢e']);

    expect(
      tokens!.filter((token) => token.type === 'operator').map((token) => token.value),
    ).toEqual(['∀', '→', '↔', '∧', '∨', '¬', '≤', '≥', '≠', '∘', '∈', '∉', '⊆', '∪', '∩', '⊢']);
    expect(
      tokens!.filter((token) => token.type === 'identifier').map((token) => token.value),
    ).toEqual(['x', 'x', 'y', 'z', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'a', 'b', 'c', 'e']);
    expect(tokens!.filter((token) => token.type === 'delimiter')).toEqual([
      { value: ',', type: 'delimiter' },
    ]);

    // 独立出现或前有空白时，× 与 λ 优先匹配 operator。
    const [spacedTokens] = tokenizeLines(provider, ['c × d', 'λ x']);
    expect(spacedTokens!.filter((token) => token.type !== 'white')).toEqual([
      { value: 'c', type: 'identifier' },
      { value: '×', type: 'operator' },
      { value: 'd', type: 'identifier' },
    ]);
    const [, lambdaTokens] = tokenizeLines(provider, ['c × d', 'λ x']);
    expect(lambdaTokens!.filter((token) => token.type !== 'white')).toEqual([
      { value: 'λ', type: 'operator' },
      { value: 'x', type: 'identifier' },
    ]);

    // 当前 identifier 延续字符集包含 \u00C0-\u024F（含 U+00D7 ×）与 \u0370-\u03FF（含 U+03BB λ），
    // 因此紧跟标识符书写时会被并入同一 identifier token。
    const [attachedTokens] = tokenizeLines(provider, ['c×d xλy']);
    expect(attachedTokens!.filter((token) => token.type !== 'white')).toEqual([
      { value: 'c×d', type: 'identifier' },
      { value: 'xλy', type: 'identifier' },
    ]);
  });

  it('整数、小数、ASCII 运算符与尖括号边界保持当前分词契约', () => {
    const provider = getMonarchProvider();
    const [numberTokens] = tokenizeLines(provider, ['0 42 3.14 => <= >= !=']);
    expect(numberTokens!.filter((token) => token.type !== 'white')).toEqual([
      { value: '0', type: 'number' },
      { value: '42', type: 'number' },
      { value: '3.14', type: 'number' },
      { value: '=>', type: 'operator' },
      { value: '<=', type: 'operator' },
      { value: '>=', type: 'operator' },
      { value: '!=', type: 'operator' },
    ]);

    // 当前 Monarch 规则未单独定义 «...» 尖括号标识符状态（与 lean-lexer.ts 不同），
    // « 与 » 回落到 defaultToken ('')，内部词元按常规规则切分。
    const [guillemetTokens] = tokenizeLines(provider, ['def «my name» := 1']);
    expect(guillemetTokens!.filter((token) => token.type !== 'white')).toEqual([
      { value: 'def', type: 'keyword' },
      { value: '«', type: '' },
      { value: 'my', type: 'identifier' },
      { value: 'name', type: 'identifier' },
      { value: '»', type: '' },
      { value: ':=', type: 'operator' },
      { value: '1', type: 'number' },
    ]);
  });
});
