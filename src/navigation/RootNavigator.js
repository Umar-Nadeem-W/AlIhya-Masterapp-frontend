import { View, ActivityIndicator } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useAuth } from "../context/AuthContext";
import { TemplatesProvider } from "../apps/mathWorkbooks/TemplatesContext";
import LoginScreen from "../screens/LoginScreen";
import DashboardScreen from "../screens/DashboardScreen";
import AppDetailScreen from "../screens/AppDetailScreen";
import TemplateEditorScreen from "../apps/mathWorkbooks/TemplateEditorScreen";
import Navbar from "../components/Navbar";

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <TemplatesProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ header: (props) => <Navbar {...props} /> }}>
          {user ? (
            <>
              <Stack.Screen name="Dashboard" component={DashboardScreen} />
              <Stack.Screen name="App" component={AppDetailScreen} />
              <Stack.Screen name="TemplateEditor" component={TemplateEditorScreen} />
            </>
          ) : (
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </TemplatesProvider>
  );
}
