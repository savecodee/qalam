import { createFileRoute } from "@tanstack/react-router";
import { Lobby } from "@/components/qalam/lobby";

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [{ title: "Qalam" }, { name: "description", content: "Qalam — two people, one page, at the same time." }],
  }),
});

function Home() {
  return (
    <main className="min-h-dvh">
      <Lobby />
    </main>
  );
}
