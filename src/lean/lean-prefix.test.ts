import { describe, expect, it } from 'vitest';
import {
  normalizePrefix,
  prependHiddenPrefix,
  shiftDiagnosticFromPrefix,
  shiftDiagnosticsFromPrefix,
  shiftLocationFromPrefix,
} from './lean-prefix';
import type { LspDiagnostic } from '../runtime/lean-session';

describe('隐藏前导代码行号平移', () => {
  it('空前导与纯空白前导返回零偏移，不改动用户代码', () => {
    expect(normalizePrefix()).toEqual({ text: '', lineCount: 0 });
    expect(normalizePrefix('   \n  ')).toEqual({ text: '', lineCount: 0 });
    const empty = normalizePrefix('');
    expect(prependHiddenPrefix(empty, 'example : True := trivial')).toBe(
      'example : True := trivial',
    );
  });

  it('非空前导统一 CRLF 并精确统计行数', () => {
    const prefix = normalizePrefix('def a := 1\r\ndef b := 2');
    expect(prefix.lineCount).toBe(2);
    expect(prefix.text).toBe('def a := 1\ndef b := 2\n');
    expect(prependHiddenPrefix(prefix, '#check a')).toBe('def a := 1\ndef b := 2\n#check a');
  });

  it('将用户区的诊断行号减回前导偏移，并将落在前导区间的报错安全锚定到第 0 行', () => {
    const userDiag: LspDiagnostic = {
      severity: 1,
      message: 'unknown identifier',
      range: { start: { line: 12, character: 2 }, end: { line: 12, character: 7 } },
    };
    expect(shiftDiagnosticFromPrefix(userDiag, 10)).toEqual({
      ...userDiag,
      range: { start: { line: 2, character: 2 }, end: { line: 2, character: 7 } },
    });

    const preludeDiag: LspDiagnostic = {
      severity: 1,
      message: 'prelude issue',
      range: { start: { line: 3, character: 4 }, end: { line: 5, character: 8 } },
    };
    expect(shiftDiagnosticFromPrefix(preludeDiag, 10)).toEqual({
      ...preludeDiag,
      range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
    });

    expect(shiftDiagnosticsFromPrefix([userDiag], 0)).toEqual([userDiag]);

    const preludeWarning: LspDiagnostic = {
      severity: 2,
      message: 'linter warning inside hidden prelude',
      range: { start: { line: 2, character: 0 }, end: { line: 2, character: 10 } },
    };
    const userWarning: LspDiagnostic = {
      severity: 2,
      message: 'unused variable in user proof',
      range: { start: { line: 11, character: 2 }, end: { line: 11, character: 5 } },
    };
    expect(shiftDiagnosticsFromPrefix([preludeWarning, preludeDiag, userWarning], 10)).toEqual([
      {
        ...preludeDiag,
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
      },
      {
        ...userWarning,
        range: { start: { line: 1, character: 2 }, end: { line: 1, character: 5 } },
      },
    ]);
  });

  it('仅回映用户代码内部的定义跳转位置，隐藏前导内部定义返回 null', () => {
    const inPrelude = shiftLocationFromPrefix(
      {
        uri: 'file:///workspace/Main.lean',
        range: { start: { line: 4, character: 0 }, end: { line: 4, character: 5 } },
      },
      8,
    );
    expect(inPrelude).toBeNull();

    const inUser = shiftLocationFromPrefix(
      {
        uri: 'file:///workspace/Main.lean',
        range: { start: { line: 11, character: 2 }, end: { line: 11, character: 9 } },
      },
      8,
    );
    expect(inUser).toEqual({
      uri: 'file:///workspace/Main.lean',
      range: { start: { line: 3, character: 2 }, end: { line: 3, character: 9 } },
    });
  });

  it('已带换行前导保持原样，零偏移与倒置区间诊断安全折叠', () => {
    expect(normalizePrefix('def a := 1\n')).toEqual({ text: 'def a := 1\n', lineCount: 1 });
    const diag: LspDiagnostic = {
      severity: 1,
      message: 'x',
      range: { start: { line: 5, character: 2 }, end: { line: 5, character: 3 } },
    };
    expect(shiftDiagnosticFromPrefix(diag, 0)).toBe(diag);
    const inverted: LspDiagnostic = {
      severity: 1,
      message: 'inv',
      range: { start: { line: 12, character: 5 }, end: { line: 10, character: 1 } },
    };
    expect(shiftDiagnosticFromPrefix(inverted, 8)).toEqual({
      ...inverted,
      range: { start: { line: 4, character: 5 }, end: { line: 4, character: 5 } },
    });
    const noSeverity: LspDiagnostic = {
      message: 'no sev',
      range: { start: { line: 10, character: 0 }, end: { line: 10, character: 1 } },
    };
    expect(shiftDiagnosticsFromPrefix([noSeverity], 8)).toEqual([
      {
        ...noSeverity,
        range: { start: { line: 2, character: 0 }, end: { line: 2, character: 1 } },
      },
    ]);
    expect(
      shiftLocationFromPrefix(
        {
          uri: 'u',
          range: { start: { line: 9, character: 0 }, end: { line: 7, character: 0 } },
        },
        8,
      ),
    ).toBeNull();
  });
});
