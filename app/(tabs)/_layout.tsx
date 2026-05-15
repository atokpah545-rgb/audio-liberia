import React from 'react';
import { Tabs } from 'expo-router';
import { TabBar } from '../../src/components/TabBar';
import { MiniPlayer } from '../../src/components/MiniPlayer';
import { View } from 'react-native';
import { useTheme } from '../../src/design-system/ThemeContext';

export default function TabLayout() {
  const theme = useTheme();

  return (
    <Tabs
      tabBar={(props) => (
        <View>
          <MiniPlayer />
          <TabBar {...props} />
        </View>
      )}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="library" />
      <Tabs.Screen name="studio" />
    </Tabs>
  );
}
