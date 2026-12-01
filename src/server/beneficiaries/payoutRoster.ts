import { prisma } from "@/lib/prisma";
import { REFERRER_DASHBOARD_ROLES } from "@/lib/referrerDashboardRoles";
import { RoleKey } from "@prisma/client";
export async function payoutRoster() {
  // Persona names (taxi/concierge/etc.) are not necessarily database RBAC roles.
  const roles = REFERRER_DASHBOARD_ROLES.filter(r => r !== "SUPERADMIN" && Object.values(RoleKey).includes(r as RoleKey)) as RoleKey[];
  const users = await prisma.user.findMany({ where: { status: "ACTIVE", NOT: [{ email: { endsWith: "@oku.demo", mode: "insensitive" } }, { email: { endsWith: "@oku.local", mode: "insensitive" } }], OR: [{ referralActor: { isNot: null } }, { referrer: { isNot: null } }, { influencer: { isNot: null } }, { roles: { some: { roleKey: { in: roles } } } }] }, select: { id: true, name: true, email: true, beneficiaryProfile: { select: { bankReadinessStatus: true, banescoAccountLast4: true } } }, orderBy: { name: "asc" } });
  const reminders = await prisma.notification.findMany({ where: { userId: { in: users.map(u => u.id) }, title: "Complete your payout setup" }, select: { userId: true, createdAt: true, deliveries: { select: { channel: true, status: true, acceptedCount: true } } }, orderBy: { createdAt: "desc" } });
  const subscriptions = await prisma.pushSubscription.groupBy({ by: ["userId"], where: { userId: { in: users.map(u => u.id) } }, _count: true });
  return users.map(u => ({ userId: u.id, name: u.name, email: u.email, status: u.beneficiaryProfile?.bankReadinessStatus ?? "NOT_STARTED", accountLast4: u.beneficiaryProfile?.banescoAccountLast4 ?? null, pushDevices: subscriptions.find(s => s.userId === u.id)?._count ?? 0, lastReminder: reminders.find(r => r.userId === u.id) ?? null }));
}
