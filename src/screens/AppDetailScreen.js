import { View, Text, StyleSheet } from "react-native";
import { APP_SCREENS } from "../apps/registry";
import { useAuth } from "../context/AuthContext";

const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export default function AppDetailScreen({ route, navigation }) {
  const { apps } = useAuth();
  const { slug } = route.params;
  // `name` arrives as a param when navigated from the Dashboard card; on a
  // direct URL load / refresh only `slug` is in the address bar, so fall
  // back to looking it up from the user's granted apps.
  const name = route.params.name || apps.find((a) => slugify(a.app_name) === slug)?.app_name;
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
