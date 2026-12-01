import { prisma } from "@/lib/prisma";
import { REFERRER_DASHBOARD_ROLES } from "@/lib/referrerDashboardRoles";
import type { RoleKey } from "@prisma/client";
export async function payoutRoster() {
  const users = await prisma.user.findMany({ where: { status: "ACTIVE", NOT: { email: { endsWith: "@oku.demo", mode: "insensitive" } }, OR: [{ referralActor: { isNot: null } }, { referrer: { isNot: null } }, { influencer: { isNot: null } }, { roles: { some: { roleKey: { in: REFERRER_DASHBOARD_ROLES.filter(r => r !== "SUPERADMIN") as RoleKey[] } } } }] }, select: { id: true, name: true, email: true, beneficiaryProfile: { select: { bankReadinessStatus: true, banescoAccountLast4: true } } }, orderBy: { name: "asc" } });
  return users.map(u => ({ userId: u.id, name: u.name, email: u.email, status: u.beneficiaryProfile?.bankReadinessStatus ?? "NOT_STARTED", accountLast4: u.beneficiaryProfile?.banescoAccountLast4 ?? null }));
}
