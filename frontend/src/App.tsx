import { Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Inbox } from "@/pages/Inbox";
import { AllItems } from "@/pages/AllItems";
import { Projects } from "@/pages/Projects";
import { ProjectDetail } from "@/pages/ProjectDetail";
import { GanttPage } from "@/pages/GanttPage";
import { Chat } from "@/pages/Chat";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Inbox />} />
        <Route path="all" element={<AllItems />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:id" element={<ProjectDetail />} />
        <Route path="gantt" element={<GanttPage />} />
        <Route path="chat" element={<Chat />} />
      </Route>
    </Routes>
  );
}
