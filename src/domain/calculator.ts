export type CalculatorOperator = '+' | '-' | '*' | '/';

export interface ExpressionEvaluationResult {
  /** Evaluated non-negative amount in currency minor units (cents or integer units for 0-decimal currencies). */
  minorUnits: number;
  /** True when the input contains at least one arithmetic operator. */
  isExpression: boolean;
  /** False when the expression ends with a trailing operator (e.g. "25 +"). */
  isComplete: boolean;
}

const OPERATOR_CHARS = new Set(['+', '-', '*', '/']);

function normalizeOperators(raw: string): string {
  return raw.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
}

export function hasArithmeticOperator(raw: string): boolean {
  const normalized = normalizeOperators(raw);
  return /[+\-*/]/.test(normalized);
}

/**
 * Sanitizes user input in a monetary calculator field while allowing digits,
 * "," / "." decimal separators, and arithmetic operators (+, -, *, /).
 */
export function sanitizeCalculatorInput(raw: string, decimals: 0 | 2 = 2): string {
  const normalized = normalizeOperators(raw);
  let result = '';
  let currentNumHasDecimal = false;
  let currentNumDecimals = 0;

  for (const ch of normalized) {
    if (ch >= '0' && ch <= '9') {
      if (currentNumHasDecimal) {
        if (currentNumDecimals >= decimals) {
          continue;
        }
        currentNumDecimals += 1;
      }
      result += ch;
      continue;
    }

    if ((ch === ',' || ch === '.') && decimals > 0) {
      if (!currentNumHasDecimal) {
        currentNumHasDecimal = true;
        currentNumDecimals = 0;
        result += ch;
      }
      continue;
    }

    if (OPERATOR_CHARS.has(ch)) {
      if (result.length === 0) {
        continue;
      }
      const last = result[result.length - 1] ?? '';
      if (OPERATOR_CHARS.has(last)) {
        result = result.slice(0, -1) + ch;
      } else if (last === ',' || last === '.') {
        result = result.slice(0, -1) + ch;
      } else {
        result += ch;
      }
      currentNumHasDecimal = false;
      currentNumDecimals = 0;
    }
  }

  return result;
}

/**
 * Appends or replaces a trailing arithmetic operator cleanly when tapped from the operator bar.
 */
export function appendCalculatorOperator(
  current: string,
  op: CalculatorOperator,
): string {
  const trimmed = normalizeOperators(current).trim();
  if (trimmed.length === 0) {
    return '';
  }

  const last = trimmed[trimmed.length - 1] ?? '';
  if (OPERATOR_CHARS.has(last) || last === ',' || last === '.') {
    const base = trimmed.slice(0, -1);
    return base.length > 0 ? `${base}${op}` : '';
  }
  return `${trimmed}${op}`;
}

/**
 * Evaluates an arithmetic monetary expression using standard operator precedence (*, / before +, -).
 * Never uses eval(). Returns null on empty input, division by zero, or negative result.
 */
export function evaluateAmountExpression(
  raw: string,
  decimals: 0 | 2 = 2,
): ExpressionEvaluationResult | null {
  const normalized = normalizeOperators(raw).replace(/[\s\u00A0]/g, '').replace(/,/g, '.');
  if (!normalized) {
    return null;
  }

  const isExpression = /[+\-*/]/.test(normalized);
  const endsWithOperator = OPERATOR_CHARS.has(normalized[normalized.length - 1] ?? '');
  const expr = endsWithOperator ? normalized.slice(0, -1) : normalized;

  if (!expr) {
    return null;
  }

  const numbers: number[] = [];
  const operators: CalculatorOperator[] = [];
  let token = '';

  for (const ch of expr) {
    if (OPERATOR_CHARS.has(ch)) {
      if (token === '' || token === '.') {
        return null;
      }
      const parsed = Number(token);
      if (!Number.isFinite(parsed)) {
        return null;
      }
      numbers.push(parsed);
      operators.push(ch as CalculatorOperator);
      token = '';
    } else if ((ch >= '0' && ch <= '9') || ch === '.') {
      token += ch;
    } else {
      return null;
    }
  }

  if (token === '' || token === '.') {
    return null;
  }
  const lastNumber = Number(token);
  if (!Number.isFinite(lastNumber)) {
    return null;
  }
  numbers.push(lastNumber);

  // Pass 1: * and /
  const reducedNumbers: number[] = [numbers[0]!];
  const reducedOps: CalculatorOperator[] = [];

  for (let i = 0; i < operators.length; i++) {
    const op = operators[i]!;
    const rhs = numbers[i + 1]!;
    if (op === '*' || op === '/') {
      const lhs = reducedNumbers.pop()!;
      if (op === '/' && rhs === 0) {
        return null;
      }
      const val = op === '*' ? lhs * rhs : lhs / rhs;
      if (!Number.isFinite(val)) {
        return null;
      }
      reducedNumbers.push(val);
    } else {
      reducedOps.push(op);
      reducedNumbers.push(rhs);
    }
  }

  // Pass 2: + and -
  let total = reducedNumbers[0]!;
  for (let i = 0; i < reducedOps.length; i++) {
    const op = reducedOps[i]!;
    const rhs = reducedNumbers[i + 1]!;
    total = op === '+' ? total + rhs : total - rhs;
  }

  if (!Number.isFinite(total) || total < 0) {
    return null;
  }

  const scale = 10 ** decimals;
  const minorUnits = Math.round(total * scale);
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) {
    return null;
  }

  return {
    minorUnits,
    isExpression,
    isComplete: !endsWithOperator,
  };
}
