import { View } from 'react-native';

import { personColors, type PersonColor } from '@/theme';

import { Text } from './text';

type AvatarProps = {
  name: string;
  color: PersonColor;
  size?: 20 | 24 | 32;
};

/** Inicial da pessoa num círculo pequeno, sempre na cor dela. */
export function Avatar({ name, color, size = 24 }: AvatarProps) {
  const initial = name.trim().charAt(0).toLocaleUpperCase('pt-BR') || '?';
  return (
    <View
      accessibilityLabel={name}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: personColors[color],
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text
        variant="label"
        color="paper"
        style={{ fontSize: size <= 20 ? 11 : size <= 24 ? 12 : 14, lineHeight: size <= 24 ? 16 : 20 }}>
        {initial}
      </Text>
    </View>
  );
}
