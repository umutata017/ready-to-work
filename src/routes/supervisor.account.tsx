import { createFileRoute } from "@tanstack/react-router";
import { AccountScreen } from "@/components/field/AccountScreen";

export const Route = createFileRoute("/supervisor/account")({
  head: () => ({
    meta: [
      { title: "Account — AdvantiQ" },
      { name: "description", content: "Profile, display, app settings and demo data." },
    ],
  }),
  component: () => <AccountScreen role="supervisor" />,
});
