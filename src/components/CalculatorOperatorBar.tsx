import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { CalculatorOperator } from '../domain/calculator';
import { hapticLight } from '../utils/haptics';

interface CalculatorOperatorBarProps {
  visible: boolean;
  previewText?: string | null;
  hasExpression: boolean;
  onOperator: (op: CalculatorOperator) => void;
  onEvaluate: () => void;
}

const OPERATORS: readonly { op: CalculatorOperator; label: string; a11y: string }[] = [
  { op: '+', label: '+', a11y: 'Addition' },
  { op: '-', label: '−', a11y: 'Soustraction' },
  { op: '*', label: '×', a11y: 'Multiplication' },
  { op: '/', label: '÷', a11y: 'Division' },
] as const;

export function CalculatorOperatorBar({
  visible,
  previewText,
  hasExpression,
  onOperator,
  onEvaluate,
}: CalculatorOperatorBarProps) {
  if (!visible) {
    return null;
  }

  return (
    <View className="w-full gap-gutter-xs">
      {hasExpression && previewText ? (
        <Text
          className="text-center font-mono text-body-sm text-primary"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {previewText}
        </Text>
      ) : null}

      <View className="flex-row items-center justify-center gap-gutter-sm">
        <View className="flex-row items-center bg-surface border border-border rounded-DEFAULT p-1 gap-1">
          {OPERATORS.map((item) => (
            <Pressable
              key={item.op}
              onPress={() => {
                hapticLight();
                onOperator(item.op);
              }}
              accessibilityRole="button"
              accessibilityLabel={item.a11y}
              className="min-w-[44px] h-10 rounded-sm items-center justify-center bg-background border border-border active:opacity-75"
            >
              <Text className="font-mono text-title-md text-on-surface">{item.label}</Text>
            </Pressable>
          ))}

          <Pressable
            onPress={() => {
              hapticLight();
              onEvaluate();
            }}
            disabled={!hasExpression}
            accessibilityRole="button"
            accessibilityLabel="Calculer le résultat"
            className={`min-w-[48px] h-10 rounded-sm items-center justify-center border active:opacity-75 ${
              hasExpression
                ? 'bg-primary border-primary'
                : 'bg-background border-border opacity-40'
            }`}
          >
            <Text
              className={`font-mono text-title-md ${
                hasExpression ? 'text-on-primary' : 'text-on-surface-muted'
              }`}
            >
              =
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
