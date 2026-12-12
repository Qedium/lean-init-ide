import { describe, expect, it } from 'vitest';
import {
  findTopLevelAssign,
  findTopLevelTerminator,
  maskLeanComments,
  maskLeanNonCode,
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
});
