import { View, Text, StyleSheet } from "react-native";
import { APP_SCREENS } from "../apps/registry";

export default function AppDetailScreen({ route, navigation }) {
  const { name, slug } = route.params;
  const AppComponent = APP_SCREENS[slug];

  if (AppComponent) {
    return <AppComponent route={route} navigation={navigation} />;
  }

  // Apps that don't have a dedicated screen yet just show their name.
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "700" },
});
