import type { ReactNode } from "react";
import { ConversationProvider } from "@/components/conversation-provider";
import WorkspaceShell from "@/components/workspace-shell";

export default function WorkspaceLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ConversationProvider>
      <WorkspaceShell>{children}</WorkspaceShell>
    </ConversationProvider>
  );
}
