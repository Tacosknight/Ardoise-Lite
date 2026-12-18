import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ExpenseFormScreen } from '../../../../src/components/ExpenseFormScreen';

export default function EditExpenseRoute() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId: string }>();
  if (!id || !expenseId) return null;
  return <ExpenseFormScreen groupId={id} expenseId={expenseId} />;
}
