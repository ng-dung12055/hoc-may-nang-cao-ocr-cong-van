import { RouterProvider } from "react-router";
import { router } from "./routes";
import { RoleProvider } from "./context/RoleContext";
import { DocumentProvider } from "./context/DocumentContext";
import { ActivityProvider } from "./context/ActivityContext";
import { SettingsProvider } from "./context/SettingsContext";

export default function App() {
  return (
    <ActivityProvider>
      <RoleProvider>
        <SettingsProvider>
          <DocumentProvider>
            <RouterProvider router={router} />
          </DocumentProvider>
        </SettingsProvider>
      </RoleProvider>
    </ActivityProvider>
  );
}
