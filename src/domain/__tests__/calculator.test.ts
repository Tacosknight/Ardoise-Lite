import {
  appendCalculatorOperator,
  evaluateAmountExpression,
  hasArithmeticOperator,
  sanitizeCalculatorInput,
} from '../calculator';

describe('quick calculator expression utilities', () => {
  it('sanitizes arithmetic expressions and prevents consecutive operators', () => {
    expect(sanitizeCalculatorInput('24,50 + 18')).toBe('24,50+18');
    expect(sanitizeCalculatorInput('10−5×2÷4')).toBe('10-5*2/4');
    expect(sanitizeCalculatorInput('10+-*5')).toBe('10*5');
    expect(sanitizeCalculatorInput('+10')).toBe('10');
    expect(sanitizeCalculatorInput('12,345+1,234')).toBe('12,34+1,23');
    expect(sanitizeCalculatorInput('1500+250,5', 0)).toBe('1500+2505');
  });

  it('appends or replaces trailing operators cleanly', () => {
    expect(appendCalculatorOperator('', '+')).toBe('');
    expect(appendCalculatorOperator('24,50', '+')).toBe('24,50+');
    expect(appendCalculatorOperator('24,50+', '-')).toBe('24,50-');
    expect(appendCalculatorOperator('24,', '*')).toBe('24*');
  });

  it('detects arithmetic operators', () => {
    expect(hasArithmeticOperator('42,50')).toBe(false);
    expect(hasArithmeticOperator('42,50+8')).toBe(true);
    expect(hasArithmeticOperator('42,50−8')).toBe(true);
  });

  it('evaluates expressions with standard operator precedence', () => {
    expect(evaluateAmountExpression('10 + 5 * 2')).toEqual({
      minorUnits: 2000,
      isExpression: true,
      isComplete: true,
    });
    expect(evaluateAmountExpression('24,50 + 18.25')).toEqual({
      minorUnits: 4275,
      isExpression: true,
      isComplete: true,
    });
    expect(evaluateAmountExpression('100 / 3')).toEqual({
      minorUnits: 3333,
      isExpression: true,
      isComplete: true,
    });
    expect(evaluateAmountExpression('50 - 12,40')).toEqual({
      minorUnits: 3760,
      isExpression: true,
      isComplete: true,
    });
  });

  it('evaluates 0-decimal currencies cleanly', () => {
    expect(evaluateAmountExpression('1200 + 350 * 2', 0)).toEqual({
      minorUnits: 1900,
      isExpression: true,
      isComplete: true,
    });
  });

  it('handles partial trailing operators smoothly and rejects invalid expressions', () => {
    expect(evaluateAmountExpression('25,5 +')).toEqual({
      minorUnits: 2550,
      isExpression: true,
      isComplete: false,
    });
    expect(evaluateAmountExpression('10 / 0')).toBeNull();
    expect(evaluateAmountExpression('5 - 10')).toBeNull();
    expect(evaluateAmountExpression('')).toBeNull();
    expect(evaluateAmountExpression('.')).toBeNull();
  });
});
