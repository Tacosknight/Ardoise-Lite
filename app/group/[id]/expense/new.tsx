import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ExpenseFormScreen } from '../../../../src/components/ExpenseFormScreen';
import { isRecurrenceFrequency } from '../../../../src/domain/recurrence';

export default function NewExpenseRoute() {
  const { id, ruleId, defaultFreq } = useLocalSearchParams<{
    id: string;
    ruleId?: string;
    defaultFreq?: string;
  }>();
  if (!id) return null;
  return (
    <ExpenseFormScreen
      groupId={id}
      recurringRuleId={ruleId}
      defaultFrequency={isRecurrenceFrequency(defaultFreq) ? defaultFreq : undefined}
    />
  );
}
