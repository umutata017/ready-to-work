import { createFileRoute } from "@tanstack/react-router";
import { AccountScreen } from "@/components/field/AccountScreen";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "Account — AdvantiQ" },
      { name: "description", content: "Profile, display and app settings." },
    ],
  }),
  component: () => <AccountScreen role="technician" />,
});
