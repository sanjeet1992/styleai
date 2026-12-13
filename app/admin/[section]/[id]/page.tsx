import Link from "next/link";
import { notFound } from "next/navigation";
import { adminGet } from "@/server/handlers/admin";
import { appContext } from "@/server/runtime";
import { currentUser, db } from "@/server/session";
import { refOptions, resourceForPage } from "@/server/admin-page";
import { AdminForm, DeleteRecord, RoleForm, RunFeedButton } from "@/components/admin/admin-forms";

export const dynamic = "force-dynamic";

export default async function AdminEdit({ params }: { params: Promise<{ section: string; id: string }> }) {
  const { section, id } = await params;
  const r = await resourceForPage(section);
  if (r.readOnly) notFound();
  const row = await adminGet(appContext(), r, decodeURIComponent(id));
  if (!row) notFound();
  const [refs, me] = await Promise.all([refOptions(r), currentUser()]);
  const currentRole =
    r.key === "users" ? ((await db().prepare("SELECT role FROM admin_users WHERE user_id = ?").bind(id).first<{ role: string }>())?.role ?? "none") : null;
  const message = r.key === "messages" ? await db().prepare("SELECT name, email, topic, message, created_at FROM contact_messages WHERE id = ?").bind(id).first<Record<string, string>>() : null;

  return (
    <div className="grid gap-8">
      <Link href={`/admin/${r.key}`} className="text-sm underline">
        Back to {r.label.toLowerCase()}
      </Link>
      <h1 className="text-4xl">
        Edit {r.label.toLowerCase().replace(/s$/, "")} <span className="text-ink-soft">#{id}</span>
      </h1>
      {message && (
        <blockquote className="rounded-md bg-chalk p-5">
          <p className="text-sm text-ink-soft">
            From {message.name} ({message.email}), topic: {message.topic}, {message.created_at}
          </p>
          <p className="mt-3 whitespace-pre-wrap">{message.message}</p>
        </blockquote>
      )}
      <AdminForm resourceKey={r.key} fields={r.fields} refs={refs} initial={row} recordId={id} />
      {r.key === "feeds" && me?.role === "admin" && <RunFeedButton feedId={id} />}
      {currentRole !== null && me?.role === "admin" && me.id !== id && <RoleForm userId={id} current={currentRole} />}
      {me?.role === "admin" && r.key !== "users" && <DeleteRecord resourceKey={r.key} recordId={id} />}
    </div>
  );
}
