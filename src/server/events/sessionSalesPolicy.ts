export function sessionSalesAllowed(member: {active: boolean; team: {active: boolean; sessionId: string}} | null, sessionId: string) {
  return !!member?.active && member.team.active && member.team.sessionId === sessionId;
}
export function canManageSalesTeam(team: {active: boolean; managerUserId: string}, userId: string) {
  return team.active && team.managerUserId === userId;
}
