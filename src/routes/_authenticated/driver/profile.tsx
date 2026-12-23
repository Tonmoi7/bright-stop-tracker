import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/components/app/ProfilePage";

export const Route = createFileRoute("/_authenticated/driver/profile")({
  head: () => ({
    meta: [
      { title: "Driver Profile – Bright Stop Tracker" },
      { name: "description", content: "Your driver account and consent settings." },
    ],
  }),
  component: () => <ProfilePage showConsent />,
});
