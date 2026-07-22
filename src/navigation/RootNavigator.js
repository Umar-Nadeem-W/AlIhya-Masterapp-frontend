import { View, ActivityIndicator } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useAuth } from "../context/AuthContext";
import LoginScreen from "../screens/LoginScreen";
import DashboardScreen from "../screens/DashboardScreen";
import AppDetailScreen from "../screens/AppDetailScreen";
import TemplateEditorScreen from "../apps/mathWorkbooks/TemplateEditorScreen";
import AttemptDetailScreen from "../apps/mathWorkbooks/AttemptDetailScreen";
import StudentReports from "../apps/mathWorkbooks/StudentReports";
import StudentUpload from "../apps/mathWorkbooks/StudentUpload";
import StudentPending from "../apps/mathWorkbooks/StudentPending";
import TeacherNewSubmissions from "../apps/mathWorkbooks/TeacherNewSubmissions";
import TeacherPreviousReturns from "../apps/mathWorkbooks/TeacherPreviousReturns";
import TeacherStudentReports from "../apps/mathWorkbooks/TeacherStudentReports";
import TeacherStudentDetail from "../apps/mathWorkbooks/TeacherStudentDetail";
import Navbar from "../components/Navbar";

const Stack = createNativeStackNavigator();

// Maps every screen to a URL path so the address bar reflects where you are
// (and refresh/back/forward work like a normal web app). `prefixes` is only
// used for native deep links; web derives the origin automatically.
const linking = {
  prefixes: [],
  config: {
    screens: {
      Login: "login",
      Dashboard: "",
      App: "app/:slug",
      TemplateEditor: "editor/template/:templateId",
      AttemptDetail: "attempt/:attemptId",
      StudentReports: "student/reports",
      StudentUpload: "student/upload",
      StudentPending: "student/pending",
      TeacherNewSubmissions: "teacher/new-submissions",
      TeacherPreviousReturns: "teacher/previous-returns",
      TeacherStudentReports: "teacher/students",
      TeacherStudentDetail: "teacher/students/:studentId",
    },
  },
};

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
    <NavigationContainer linking={linking}>
      <Stack.Navigator screenOptions={{ header: (props) => <Navbar {...props} /> }}>
        {user ? (
          <>
            <Stack.Screen name="Dashboard" component={DashboardScreen} />
            <Stack.Screen name="App" component={AppDetailScreen} />
            <Stack.Screen name="TemplateEditor" component={TemplateEditorScreen} />
            <Stack.Screen name="AttemptDetail" component={AttemptDetailScreen} />
            <Stack.Screen name="StudentReports" component={StudentReports} />
            <Stack.Screen name="StudentUpload" component={StudentUpload} />
            <Stack.Screen name="StudentPending" component={StudentPending} />
            <Stack.Screen name="TeacherNewSubmissions" component={TeacherNewSubmissions} />
            <Stack.Screen name="TeacherPreviousReturns" component={TeacherPreviousReturns} />
            <Stack.Screen name="TeacherStudentReports" component={TeacherStudentReports} />
            <Stack.Screen name="TeacherStudentDetail" component={TeacherStudentDetail} />
          </>
        ) : (
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
