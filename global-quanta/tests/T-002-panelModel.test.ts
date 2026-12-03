// T-002 · GPT (Codex CLI) · 2026-12-03 22:20 UTC · Claude kiểm lại trước khi giữ
import { describe, it, expect } from 'vitest';
import { tokenOf, relativeWeights } from '../src/lib/quant-core/elliott/v4/panelModel';

describe('tokenOf', () => {
  it.each(['0', '1', '2', '3', '4', '5'])('giữ nguyên chữ số %s', (digit) => {
    expect(tokenOf(digit)).toBe(digit);
  });

  it.each([
    [' (3) ', '3'],
    ['i', '1'],
    ['[ii]', '2'],
    ['iii', '3'],
    ['(iv)', '4'],
    ['{v}', '5'],
    ['a', 'A'],
    ['[B]', 'B'],
    ['c', 'C'],
    ['D', 'D'],
    ['e', 'E'],
    ['(w)', 'W'],
    ['X', 'X'],
    ['{y}', 'Y'],
  ])('chuẩn hóa nhãn "%s" thành "%s"', (label, expected) => {
    expect(tokenOf(label)).toBe(expected);
  });

  it.each(['', ' [] ', '6', '10', 'IV', 'vi', 'F', 'Z', 'A-B'])(
    'trả về null cho nhãn "%s"',
    (label) => {
      expect(tokenOf(label)).toBeNull();
    },
  );
});

describe('relativeWeights', () => {
  it('trả về mảng rỗng khi không có điểm', () => {
    expect(relativeWeights([])).toEqual([]);
  });

  it('chuẩn hóa điểm dương theo đúng thứ tự và cho điểm âm hoặc bằng 0 trọng số 0', () => {
    expect(relativeWeights([3, -2, 0, 1])).toEqual([0.75, 0, 0, 0.25]);
  });

  it('chia đều trọng số khi mọi điểm bằng 0', () => {
    expect(relativeWeights([0, 0, 0])).toEqual([1 / 3, 1 / 3, 1 / 3]);
  });

  it('chia đều trọng số khi mọi điểm đều âm', () => {
    expect(relativeWeights([-1, -9])).toEqual([0.5, 0.5]);
  });

  it('chia đều trọng số khi có NaN, kể cả khi các điểm còn lại dương', () => {
    expect(relativeWeights([1, NaN, 7])).toEqual([1 / 3, 1 / 3, 1 / 3]);
  });
});
