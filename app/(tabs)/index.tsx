import { Redirect, type Href } from 'expo-router';

export default function TabIndexRedirect() {
  return <Redirect href={'/(tabs)/briefing' as Href} />;
}