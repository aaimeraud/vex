import { redirect } from "next/navigation";

import { currentParticipant } from "@/lib/auth/session";

// The real role check of /admin (the proxy only redirects for comfort).
// currentParticipant() verifies the JWT with getClaims(), never getSession().
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const participant = await currentParticipant();
  if (participant === null) {
    redirect("/login");
  }
  if (participant.role !== "responder") {
    // Silent: the user never learns that /admin exists.
    redirect("/");
  }
  return children;
}
