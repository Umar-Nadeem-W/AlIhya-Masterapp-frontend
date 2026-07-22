import { useAuth } from "../../context/AuthContext";
import TeacherAttemptsList from "./TeacherAttemptsList";

// Submissions this teacher has already scored (scored_by = my uuid).
export default function TeacherPreviousReturns({ navigation }) {
  const { user } = useAuth();
  return (
    <TeacherAttemptsList
      navigation={navigation}
      filters={{ scored_by: user.uuid }}
      emptyText="You haven't graded anything yet."
    />
  );
}
