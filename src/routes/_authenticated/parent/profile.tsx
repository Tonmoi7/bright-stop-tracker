import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/components/app/ProfilePage";

export const Route = createFileRoute("/_authenticated/parent/profile")({
  head: () => ({ meta: [{ title: "Profile – Smart School Bus" }, { name: "description", content: "Your parent account details." }] }),
  component: () => <ProfilePage />,
});
