import { describe, expect, it } from 'vitest';
import { findDeclaration } from './lean-declaration';

const linesOf = (source: string) => source.replace(/^\n/, '').split('\n');

describe('声明定位', () => {
  it('解析单行 theorem 并保留完整命题', () => {
    const lines = linesOf(`
theorem add_comm (a b : Nat) : a + b = b + a := by
  induction a with
`);

    expect(findDeclaration(lines, 1)).toEqual({
      startLine: 0,
      signature: 'theorem add_comm (a b : Nat) : a + b = b + a',
    });
  });

  it('跨行签名会拼接成一行', () => {
    const lines = linesOf(`
theorem add_comm (a b : Nat) :
    a + b = b + a := by
  induction a with
`);

    expect(findDeclaration(lines, 2)?.signature).toBe(
      'theorem add_comm (a b : Nat) : a + b = b + a',
    );
  });

  it('光标在声明之前时返回 null', () => {
    const lines = linesOf(`
import Init

theorem foo : True := trivial
`);

    expect(findDeclaration(lines, 0)).toBeNull();
    expect(findDeclaration(lines, 1)).toBeNull();
  });

  it('多声明文件里取光标所属的那一个', () => {
    const lines = linesOf(`
theorem first : True := trivial

theorem second : 1 = 1 := rfl
  -- 光标在这里
`);

    const found = findDeclaration(lines, 3);
    expect(found?.startLine).toBe(2);
    expect(found?.signature).toBe('theorem second : 1 = 1');
  });

  it('识别 example / def / instance / inductive', () => {
    const cases: Array<[string, string]> = [
      ['example : 1 = 1 := rfl', 'example : 1 = 1'],
      ['def double (n : Nat) : Nat := n + n', 'def double (n : Nat) : Nat'],
      ['instance : Inhabited Nat := ⟨0⟩', 'instance : Inhabited Nat'],
      ['inductive Color where', 'inductive Color'],
    ];

    for (const [source, expected] of cases) {
      expect(findDeclaration([source], 0)?.signature, source).toBe(expected);
    }
  });

  it('没有声明关键字时返回 null', () => {
    expect(findDeclaration([], 0)).toBeNull();
    expect(findDeclaration(['import Init', 'open Nat'], 1)).toBeNull();
  });

  it('超长签名在第 6 行处截断', () => {
    const lines = linesOf(`
theorem long
  (a : Nat)
  (b : Nat)
  (c : Nat)
  (d : Nat)
  (e : Nat)
  (f : Nat) :
  a = a := by
  rfl
`);

    const found = findDeclaration(lines, 8);
    expect(found?.signature).toContain('theorem long');
    expect(found?.signature).toContain('(e : Nat)');
    expect(found?.signature).not.toContain('a = a');
  });

  it('压平多余空白', () => {
    const lines = ['theorem   spaced    (a:  Nat)  :   a  =  a  := by'];

    expect(findDeclaration(lines, 0)?.signature).toBe('theorem spaced (a: Nat) : a = a');
  });

  it('光标行越界时夹到有效范围', () => {
    const lines = ['theorem foo : True := trivial'];

    expect(findDeclaration(lines, -5)?.startLine).toBe(0);
    expect(findDeclaration(lines, 99)?.startLine).toBe(0);
  });

  it('签名在 where 处截断', () => {
    const lines = linesOf(`
def helper : Nat -> Nat
  | 0 => 0
  | n => n
`);

    expect(findDeclaration(lines, 2)?.signature).toBe('def helper : Nat -> Nat');
  });

  it('识别 abbrev / lemma / structure / class / opaque 并在空行处截断签名', () => {
    const cases: Array<[string, string]> = [
      ['lemma helper (n : Nat) : n = n := by', 'lemma helper (n : Nat) : n = n'],
      ['abbrev MyNat := Nat', 'abbrev MyNat'],
      ['structure Point where', 'structure Point'],
      ['class Monoid (α : Type) where', 'class Monoid (α : Type)'],
      ['opaque secret : Nat := 0', 'opaque secret : Nat'],
    ];

    for (const [source, expected] of cases) {
      expect(findDeclaration([source], 0)?.signature, source).toBe(expected);
    }

    const withBlank = linesOf(`
theorem split_header
  (n : Nat)

  : n = n := by
  rfl
`);
    expect(findDeclaration(withBlank, 4)?.signature).toBe('theorem split_header (n : Nat)');
  });

  it('支持声明修饰符前缀与默认参数括号内 `:=` 不误截断', () => {
    const lines = linesOf(`
@[simp] private theorem helper (x : Nat := 0) : x = x := by
  rfl
`);
    expect(findDeclaration(lines, 1)).toEqual({
      startLine: 0,
      signature: '@[simp] private theorem helper (x : Nat := 0) : x = x',
    });

    const withComment = linesOf(`
/- theorem fake : False := by -/
protected lemma real (n : Nat) : n = n := rfl
`);
    expect(findDeclaration(withComment, 1)).toEqual({
      startLine: 1,
      signature: 'protected lemma real (n : Nat) : n = n',
    });
  });

  it('光标位于 #eval / #check / #print / #reduce 顶层命令时返回 null', () => {
    const lines = linesOf(`
def slowFib : Nat -> Nat | 0 => 0 | 1 => 1 | n + 2 => slowFib n + slowFib (n + 1)
#eval slowFib 35
#check slowFib
`);

    expect(findDeclaration(lines, 0)?.signature).toContain('def slowFib');
    expect(findDeclaration(lines, 1)).toBeNull();
    expect(findDeclaration(lines, 2)).toBeNull();
  });
});

describe('findDeclaration', () => {
  it('ignores :=, by, and where inside string literals when locating signature terminators', () => {
    const lines = linesOf(`
theorem msg_eq (s : String := "a := b by c where d") : s = "x := y by z where w" := by
  rfl
`);
    expect(findDeclaration(lines, 1)).toEqual({
      startLine: 0,
      signature: 'theorem msg_eq (s : String := "a := b by c where d") : s = "x := y by z where w"',
    });
  });

  it('ignores pipes and fake declarations inside multi-line string literals', () => {
    const lines = linesOf(`
def doc : String := "line1
| not a match branch
theorem fake : False := by
end"
`);
    expect(findDeclaration(lines, 3)).toEqual({
      startLine: 0,
      signature: 'def doc : String',
    });

    const sigWithMultiline = linesOf(`
theorem multi_sig
  (s : String := "first
| not_branch
theorem fake : False := by") : s = s := by
  rfl
`);
    expect(findDeclaration(sigWithMultiline, 4)).toEqual({
      startLine: 0,
      signature:
        'theorem multi_sig (s : String := "first | not_branch theorem fake : False := by") : s = s',
    });
  });

  it('does not truncate signature on blank lines inside multi-line string literals', () => {
    const blankInString = linesOf(`
theorem msg_blank
  (s : String := "hello

world") : s = s := by
  rfl
`);
    expect(findDeclaration(blankInString, 4)).toEqual({
      startLine: 0,
      signature: 'theorem msg_blank (s : String := "hello world") : s = s',
    });

    const escapedQuoteBeforeBlank = linesOf(`
theorem escaped_blank (s : String := "say \\"hi\\"

again") : s = s := by
  rfl
`);
    expect(findDeclaration(escapedQuoteBeforeBlank, 3)).toEqual({
      startLine: 0,
      signature: 'theorem escaped_blank (s : String := "say \\"hi\\" again") : s = s',
    });

    const rawStringWithBlank = linesOf(`
theorem raw_blank (s : String := r#"first

second"#) : s = s := by
  rfl
`);
    expect(findDeclaration(rawStringWithBlank, 3)).toEqual({
      startLine: 0,
      signature: 'theorem raw_blank (s : String := r#"first second"#) : s = s',
    });
  });
});
