import { useState } from "react";
import { View, Text, Pressable, StyleSheet, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../context/AuthContext";

const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export default function Navbar({ navigation, route }) {
  const { user, apps, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  let title = "AlIhya";
  if (route?.name === "App") {
    // `name` is a nav param when arriving from the Dashboard card; on a
    // direct URL load / refresh only the slug is in the address bar.
    title = route.params?.name || apps.find((a) => slugify(a.app_name) === route.params?.slug)?.app_name;
  } else if (route?.name === "TemplateEditor") title = "Edit Template";
  else if (route?.name === "AttemptDetail") title = "Attempt";
  else if (route?.name === "StudentReports") title = "My Reports";
  else if (route?.name === "StudentUpload") title = "Upload New Assignment";
  else if (route?.name === "StudentPending") title = "Pending Evaluation";
  else if (route?.name === "TeacherNewSubmissions") title = "New Submissions";
  else if (route?.name === "TeacherPreviousReturns") title = "Previous Returns";
  else if (route?.name === "TeacherStudentReports") title = "Student Reports";
  else if (route?.name === "TeacherStudentDetail") title = route.params?.studentName || "Student Report";

  const closeMenu = () => setMenuOpen(false);

  const goHome = () => {
    closeMenu();
    navigation.navigate("Dashboard");
  };

  const handleLogout = () => {
    closeMenu();
    logout();
  };

  // Every page except Dashboard (the true home) gets a back action. Prefer
  // popping real navigation history; if there isn't any (e.g. a hard refresh
  // or direct URL load landed straight here with no stack behind it), fall
  // back to Dashboard so the button is never a dead end.
  const showBack = route?.name !== "Dashboard";
  const handleBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Dashboard"));

  return (
    <View style={[styles.container, { paddingTop: insets.top + 10 }]}>
      <View style={styles.left}>
        {showBack && (
          <Pressable style={styles.backButton} onPress={handleBack} hitSlop={10}>
            <Text style={styles.backButtonText}>‹</Text>
          </Pressable>
        )}
        <Text style={styles.brand}>{title}</Text>
      </View>

      <Pressable onPress={() => setMenuOpen(true)}>
        <Text style={styles.username}>{user?.username} ▾</Text>
      </Pressable>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={closeMenu}>
        <Pressable style={styles.backdrop} onPress={closeMenu}>
          <View style={[styles.menu, { top: insets.top + 46 }]}>
            <View style={styles.roleRow}>
              <Text style={styles.roleLabel}>Role</Text>
              <Text style={styles.roleValue}>{user?.role}</Text>
            </View>
            <View style={styles.divider} />
            <Pressable style={styles.menuItem} onPress={goHome}>
              <Text style={styles.link}>Home</Text>
            </Pressable>
            <Pressable style={styles.menuItem} onPress={handleLogout}>
              <Text style={styles.logoutLink}>Logout</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    backgroundColor: "#fff",
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backButton: {
    paddingHorizontal: 4,
  },
  backButtonText: {
    fontSize: 26,
    fontWeight: "700",
    color: "#2563eb",
    lineHeight: 26,
  },
  brand: {
    fontSize: 18,
    fontWeight: "700",
  },
  username: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
  },
  backdrop: {
    flex: 1,
  },
  menu: {
    position: "absolute",
    right: 16,
    backgroundColor: "#fff",
    borderRadius: 8,
    paddingVertical: 4,
    minWidth: 120,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  roleRow: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
  },
  roleLabel: {
    fontSize: 11,
    color: "#9ca3af",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  roleValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    textTransform: "capitalize",
  },
  divider: {
    height: 1,
    backgroundColor: "#e5e7eb",
    marginVertical: 4,
  },
  menuItem: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  link: {
    color: "#2563eb",
    fontSize: 14,
    fontWeight: "600",
  },
  logoutLink: {
    color: "#dc2626",
    fontSize: 14,
    fontWeight: "600",
  },
});
