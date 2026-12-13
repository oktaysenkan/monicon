import { createFileRoute } from "@tanstack/react-router";
import HomeIcon from "../components/icons/mdi/home";
import AccountIcon from "../components/icons/mdi/account";
import ActivityIcon from "../components/icons/feather/activity";
import ApacheLogo from "../components/icons/logos/apache";
import BadgeCheckIcon from "../components/icons/lucide/badge-check";
import CloudDownloadIcon from "../components/icons/lucide/cloud-download";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return (
    <main
      style={{
        display: "flex",
        height: "100vh",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
      }}
    >
      <HomeIcon width={40} height={40} />
      <AccountIcon width={40} height={40} />
      <ActivityIcon width={40} height={40} />
      <ApacheLogo width={40} height={40} />
      <BadgeCheckIcon width={40} height={40} />
      <CloudDownloadIcon width={40} height={40} />
    </main>
  );
}
