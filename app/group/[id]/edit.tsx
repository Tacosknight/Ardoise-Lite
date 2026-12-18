import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { GroupFormScreen } from '../../../src/components/GroupFormScreen';

export default function EditGroupRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GroupFormScreen groupId={id} />;
}
