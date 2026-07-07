// Maps an app slug to the component that renders it. Apps not listed here
// fall back to the generic placeholder in AppDetailScreen.
import MathWorkbooksScreen from "./mathWorkbooks/MathWorkbooksScreen";

export const APP_SCREENS = {
  "math-workbooks": MathWorkbooksScreen,
};
