import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { Input, PageHeader, Table, Td } from "@/components/ui";

export const metadata = { title: "Audit log" };

export default async function AdminAudit({ searchParams }: { searchParams: Promise<{ entity?: string; entityId?: string; action?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.AuditLogWhereInput = {};
  if (sp.entity) where.entity = sp.entity;
  if (sp.entityId) where.entityId = sp.entityId;
  if (sp.action) where.action = { contains: sp.action };
  const logs = await db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 100, take: 100 });
  const actors = await db.user.findMany({ where: { id: { in: [...new Set(logs.map((l) => l.actorId).filter((x): x is string => !!x))] } }, select: { id: true, name: true, phone: true } });
  const actor = new Map(actors.map((a) => [a.id, a.name ?? a.phone]));
  return (
    <div>
      <PageHeader title="Audit log" subtitle="Append-only record of admin, vendor and system changes (cannot be edited or deleted)." />
      <form className="mb-3 flex flex-wrap gap-2">
        <Input name="action" defaultValue={sp.action} placeholder="action contains…" className="w-48" />
        <Input name="entity" defaultValue={sp.entity} placeholder="entity (shop, order…)" className="w-48" />
        <Input name="entityId" defaultValue={sp.entityId} placeholder="entity id" className="w-64" />
        <button className="rounded-lg bg-brand-green px-4 text-sm font-semibold text-white">Filter</button>
      </form>
      <Table head={["When", "Actor", "Action", "Entity", "Change", "IP"]}>
        {logs.map((l) => (
          <tr key={l.id}>
            <Td className="whitespace-nowrap text-xs">{formatDateTime(l.createdAt)}</Td>
            <Td className="text-xs">
              {l.actorId ? actor.get(l.actorId) ?? l.actorId : "system"} <span className="text-gray-500">({l.actorRole})</span>
            </Td>
            <Td className="font-mono text-xs">{l.action}</Td>
            <Td className="text-xs">
              <Link href={`/admin/audit?entity=${l.entity}&entityId=${l.entityId ?? ""}`} className="text-brand-green">
                {l.entity}
              </Link>
              <div className="font-mono text-[10px] text-gray-500">{l.entityId}</div>
            </Td>
            <Td className="max-w-md">
              {(l.before != null || l.after != null) && (
                <details>
                  <summary className="cursor-pointer text-xs text-brand-green">view</summary>
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-[10px]">
                    {l.before != null && `BEFORE ${JSON.stringify(l.before, null, 1)}\n`}
                    {l.after != null && `AFTER ${JSON.stringify(l.after, null, 1)}`}
                  </pre>
                </details>
              )}
            </Td>
            <Td className="text-xs">{l.ip}</Td>
          </tr>
        ))}
      </Table>
      <div className="mt-3 flex justify-between text-sm">
        {page > 1 ? <Link href={`?${new URLSearchParams({ ...sp, page: String(page - 1) } as Record<string, string>)}`}>← Newer</Link> : <span />}
        {logs.length === 100 && <Link href={`?${new URLSearchParams({ ...sp, page: String(page + 1) } as Record<string, string>)}`}>Older →</Link>}
      </div>
    </div>
  );
}
