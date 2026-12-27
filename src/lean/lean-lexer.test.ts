import { describe, expect, it } from 'vitest';
import {
  findTopLevelAssign,
  findTopLevelTerminator,
  maskLeanComments,
  maskLeanNonCode,
  maskLeanSource,
} from './lean-lexer';

describe('lean-lexer 单遍状态机词法遮罩器', () => {
  it('阻止 `-- /- ... -- -/` 注释混淆绕过，保留中间真实代码', () => {
    const bypass = `-- /-\naxiom cheat : False\n-- -/\ntheorem t : True := trivial`;
    const masked = maskLeanNonCode(bypass);
    expect(masked).toHaveLength(bypass.length);
    expect(masked).toContain('axiom cheat : False');
    expect(masked).toContain('theorem t : True := trivial');
  });

  it('正确处理多层嵌套 `/- ... /- ... -/ ... -/` 块注释并保持等长与换行', () => {
    const code = `/- outer /- inner sorry -/ still comment -/\ntheorem t : True := by\n  rfl\n`;
    const masked = maskLeanNonCode(code);
    expect(masked).toHaveLength(code.length);
    expect(masked).not.toContain('sorry');
    expect(masked).not.toContain('still comment');
    expect(masked).toContain('theorem t : True := by');
    expect(masked.split('\n')).toHaveLength(code.split('\n').length);
  });

  it('字符串、原始字符串、字符字面量与 `«...»` 内的注释定界符不会误开启注释', () => {
    const code = [
      'def s1 := "-- sorry /-"',
      'def s2 := r#"/- sorry --"#',
      'def s3 := r##"a "# b /- sorry"##',
      "def c1 := '\"'",
      'def «-- /-» := 1',
      'theorem t : True := by sorry',
    ].join('\n');

    const commentsOnly = maskLeanComments(code);
    expect(commentsOnly).toHaveLength(code.length);
    expect(commentsOnly).toContain('def s1 := "-- sorry /-"');
    expect(commentsOnly).toContain('def «-- /-» := 1');
    expect(commentsOnly).toContain('theorem t : True := by sorry');

    const nonCode = maskLeanNonCode(code);
    expect(nonCode).toHaveLength(code.length);
    expect(nonCode.match(/\bsorry\b/g)).toHaveLength(1);
    expect(nonCode).toContain('def «-- /-» := 1');
  });

  it('findTopLevelAssign 与 findTopLevelTerminator 跳过括号内 `:=` 并定位顶层截断点', () => {
    const sig = 'theorem foo (x : Nat := 0) (y : Nat := 1) : x + y = y + x := by';
    const assignIdx = findTopLevelAssign(sig);
    expect(sig.slice(0, assignIdx).trim()).toBe(
      'theorem foo (x : Nat := 0) (y : Nat := 1) : x + y = y + x',
    );
    expect(findTopLevelTerminator(sig)).toBe(assignIdx);

    const whereSig = 'structure Point (x : Nat := 0) where';
    const whereIdx = findTopLevelTerminator(whereSig);
    expect(whereSig.slice(0, whereIdx).trim()).toBe('structure Point (x : Nat := 0)');
  });

  it('覆盖未闭合字符串/引用/字符/块注释、转义字符、标识符后缀撇号与原始字符串边界', () => {
    expect(maskLeanNonCode('"-- unterminated')).toHaveLength('"-- unterminated'.length);
    expect(maskLeanNonCode('"a\\"b" sorry')).toContain('sorry');
    expect(maskLeanNonCode('def r := r#"unterminated raw')).toContain('r#"');
    expect(maskLeanNonCode('def r := rec"not raw" sorry')).toContain('sorry');
    expect(maskLeanNonCode("def c := '\\n' sorry")).toContain('sorry');
    expect(maskLeanNonCode("def rec' := 1\nsorry")).toContain('sorry');
    expect(maskLeanNonCode('-- eof comment')).toBe(' '.repeat('-- eof comment'.length));
    expect(maskLeanSource('«unterminated')).toBe('«unterminated');
    expect(maskLeanNonCode('/- a /- b -/ c -/ sorry')).toContain('sorry');
    expect(maskLeanNonCode('/- a /- b')).not.toContain('b');
    expect(maskLeanNonCode('/- a /- b -/ c')).not.toContain('b');
    expect(maskLeanComments('"x" y')).toContain('"x"');
    expect(maskLeanSource('"a\nb"', { maskStrings: true })).toContain('\n');
    expect(maskLeanSource('"--"', { maskStrings: true })).not.toContain('--');
    expect(maskLeanSource('r"a"', { maskStrings: true })).not.toContain('a');
  });

  it('顶层定位器跳过 guillemet 标识符、忽略不配对闭括号并从负起点安全查找', () => {
    expect(findTopLevelAssign('def «a := b» := by')).toBe('def «a := b» '.length);
    expect(findTopLevelAssign('def f := (x : Nat := 1)')).toBe('def f '.length);
    expect(findTopLevelAssign('def f ) := 1')).toBe('def f ) '.length);
    expect(findTopLevelAssign('no assign', -5)).toBe(-1);
    expect(findTopLevelAssign('')).toBe(-1);

    expect(findTopLevelTerminator('def «where» := 1')).toBe('def «where» '.length);
    expect(findTopLevelTerminator('def byline := 1')).toBe('def byline '.length);
    expect(findTopLevelTerminator('def whereis := 1')).toBe('def whereis '.length);
    expect(findTopLevelTerminator('structure S where')).toBe('structure S '.length);
    expect(findTopLevelTerminator('theorem t : True := by')).toBe('theorem t : True '.length);
    expect(findTopLevelTerminator('')).toBe(-1);
    expect(findTopLevelTerminator('def f (x : Nat) where', -3)).toBeGreaterThanOrEqual(0);
  });

  it('正确遮罩 \\xHH 与 \\uHHHH 字符字面量转义并保持等长与后续注释遮罩', () => {
    const code = [
      "def c1 := '\\x41' -- comment",
      "def c2 := '\\x27' -- quote",
      "def c3 := '\\u0041' -- unicode",
      "def c4 := '\\u1F60' -- emoji",
      'def ok := sorry',
    ].join('\n');

    const nonCode = maskLeanNonCode(code);
    expect(nonCode).toHaveLength(code.length);
    expect(nonCode).toContain("def c1 := '    '");
    expect(nonCode).toContain("def c2 := '    '");
    expect(nonCode).toContain("def c3 := '      '");
    expect(nonCode).toContain("def c4 := '      '");
    expect(nonCode).not.toContain('comment');
    expect(nonCode).not.toContain('quote');
    expect(nonCode).not.toContain('unicode');
    expect(nonCode).not.toContain('emoji');
    expect(nonCode).toContain('def ok := sorry');
    expect(nonCode.split('\n')).toHaveLength(code.split('\n').length);

    const commentsOnly = maskLeanComments(code);
    expect(commentsOnly).toHaveLength(code.length);
    expect(commentsOnly).toContain("def c1 := '\\x41'");
    expect(commentsOnly).toContain("def c2 := '\\x27'");
    expect(commentsOnly).toContain("def c3 := '\\u0041'");
    expect(commentsOnly).toContain("def c4 := '\\u1F60'");
    expect(commentsOnly).not.toContain('comment');
    expect(commentsOnly).not.toContain('quote');
    expect(commentsOnly).not.toContain('unicode');
    expect(commentsOnly).not.toContain('emoji');

    // 非法转义不被误判为合法 hex/unicode 字符字面量
    for (const bad of ["def b1 := '\\xZZ'", "def b2 := '\\u123'", "def b3 := '\\u123G'"]) {
      const masked = maskLeanNonCode(bad);
      expect(masked).toHaveLength(bad.length);
      expect(masked).toBe(bad);
    }
  });

  it('正确校验并遮罩 \\u{H...} 变长 Unicode 标量字符转义且拒绝非法码点/未闭合形式', () => {
    const code = [
      "def u0 := '\\u{0}' -- zero",
      "def u1 := '\\u{41}' -- A",
      "def u2 := '\\u{1F600}' -- emoji",
      "def u3 := '\\u{10FFFF}' -- max",
      'def ok := sorry',
    ].join('\n');

    const nonCode = maskLeanNonCode(code);
    expect(nonCode).toHaveLength(code.length);
    expect(nonCode).toContain("def u0 := '     '");
    expect(nonCode).toContain("def u1 := '      '");
    expect(nonCode).toContain("def u2 := '         '");
    expect(nonCode).toContain("def u3 := '          '");
    expect(nonCode).not.toContain('zero');
    expect(nonCode).not.toContain('emoji');
    expect(nonCode).not.toContain('max');
    expect(nonCode).toContain('def ok := sorry');
    expect(nonCode.split('\n')).toHaveLength(code.split('\n').length);

    const commentsOnly = maskLeanComments(code);
    expect(commentsOnly).toHaveLength(code.length);
    expect(commentsOnly).toContain("def u0 := '\\u{0}'");
    expect(commentsOnly).toContain("def u1 := '\\u{41}'");
    expect(commentsOnly).toContain("def u2 := '\\u{1F600}'");
    expect(commentsOnly).toContain("def u3 := '\\u{10FFFF}'");
    expect(commentsOnly).not.toContain('zero');
    expect(commentsOnly).not.toContain('emoji');

    // 非法形式不得吞噬后续代码或掩盖 sorry
    for (const bad of [
      "def b1 := '\\u{}' sorry",
      "def b2 := '\\u{zz}' sorry",
      "def b3 := '\\u{110000}' sorry",
      "def b4 := '\\u{0000041}' sorry",
      "def b5 := '\\u{D800}' sorry",
      "def b6 := '\\u{DFFF}' sorry",
      "def b7 := '\\u{41 sorry",
      "def b8 := '\\u{41} sorry",
    ]) {
      const masked = maskLeanNonCode(bad);
      expect(masked).toHaveLength(bad.length);
      expect(masked).toBe(bad);
      expect(masked).toContain('sorry');
    }
  });

  it('按模式栈处理插值字符串 s!"{...}"/m!"{...}"/f!"{...}"，保留表达式代码并遮罩字面量与内部注释', () => {
    const code = [
      'def a := s!"sorry \\{not_code} {by native_decide}"',
      'def b := m!"outer {s!"inner {by sorry}"}"',
      'def c := f!"\\\\{by admit}"',
      'def d := «myInterp»!"{-- }\n  let _ := \x27}\x27; let _ := "}"; let _ := «}»; (fun _ => by { unsafe })}"',
      'def e := if x != "sorry" then !"unsafe" else ""',
    ].join('\n');

    const nonCode = maskLeanNonCode(code);
    expect(nonCode).toHaveLength(code.length);
    expect(nonCode.split('\n')).toHaveLength(code.split('\n').length);
    expect(nonCode).toContain('{by native_decide}');
    expect(nonCode).toContain('{by sorry}');
    expect(nonCode).toContain('{by admit}');
    expect(nonCode).toContain('by { unsafe }');
    expect(nonCode).not.toContain('not_code');
    expect(nonCode).not.toContain('outer');
    expect(nonCode).not.toContain('inner');
    expect(nonCode).not.toContain('-- }');
    // 非插值字符串（!= "..." 与独立 !"..."）仍被完全遮罩
    expect(nonCode.match(/\bsorry\b/g)).toHaveLength(1);
    expect(nonCode.match(/\bunsafe\b/g)).toHaveLength(1);

    const commentsOnly = maskLeanComments(code);
    expect(commentsOnly).toHaveLength(code.length);
    expect(commentsOnly).not.toContain('-- }');
    expect(commentsOnly).toContain('outer');
    expect(commentsOnly).toContain('{by native_decide}');

    // 未闭合插值字符串或未闭合花括号均安全结束且保持等长
    for (const unterminated of ['def u1 := s!"unclosed', 'def u2 := s!"{by sorry']) {
      const masked = maskLeanNonCode(unterminated);
      expect(masked).toHaveLength(unterminated.length);
    }
  });
});
