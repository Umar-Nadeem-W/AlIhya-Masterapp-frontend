import TeacherAttemptsList from "./TeacherAttemptsList";

// Submissions awaiting grading.
export default function TeacherNewSubmissions({ navigation }) {
  return (
    <TeacherAttemptsList
      navigation={navigation}
      filters={{ status: "submitted" }}
      emptyText="No new submissions."
    />
  );
}
