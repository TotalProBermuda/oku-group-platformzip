import {beforeEach,describe,expect,it,vi} from "vitest";
import {sessionSalesAllowed,canManageSalesTeam} from "@/server/events/sessionSalesPolicy";
const mocks=vi.hoisted(()=>({auditLog:{count:vi.fn().mockResolvedValue(0)},order:{findUnique:vi.fn()},ledgerEntry:{create:vi.fn()},eventSalesTeam:{findUnique:vi.fn(),findMany:vi.fn()},eventSalesMember:{upsert:vi.fn()},user:{findUnique:vi.fn(),create:vi.fn()},token:vi.fn()}));
vi.mock("@/lib/prisma",()=>({prisma:mocks}));
vi.mock("@/server/auth/passwordless",()=>({issuePasswordlessToken:mocks.token}));
vi.mock("@/server/events/subCommissionService",()=>({createSubCommissionIfApplicable:vi.fn(),reverseSubCommissionForRefund:vi.fn()}));
import {createCommissionIfAttributed} from "@/server/commerce/commissions";
import {inviteSalesMember,listSalesWorkspace} from "@/server/events/sessionSalesService";
beforeEach(()=>vi.clearAllMocks());
describe("single-session non-remunerated sales",()=>{
 it("allows the assigned date only",()=>{const member={active:true,team:{active:true,sessionId:"jan6"}};expect(sessionSalesAllowed(member,"jan6")).toBe(true);expect(sessionSalesAllowed(member,"jan13")).toBe(false);expect(sessionSalesAllowed(null,"jan6")).toBe(false);});
 it("rejects paused teams and members",()=>{expect(sessionSalesAllowed({active:false,team:{active:true,sessionId:"jan6"}},"jan6")).toBe(false);expect(sessionSalesAllowed({active:true,team:{active:false,sessionId:"jan6"}},"jan6")).toBe(false);});
 it("does not let a seller or another organisation manage invitations",()=>{expect(canManageSalesTeam({active:true,managerUserId:"elizabeth"},"alexis")).toBe(false);expect(canManageSalesTeam({active:false,managerUserId:"elizabeth"},"elizabeth")).toBe(false);});
 it("does not create any commission even if a legacy influencer anchor exists",async()=>{mocks.order.findUnique.mockResolvedValue({eventSalesMemberId:"seller",attributedInfluencerId:"legacy",attributedInfluencer:{commissionRateBps:1000}});expect(await createCommissionIfAttributed("order")).toBeNull();expect(mocks.ledgerEntry.create).not.toHaveBeenCalled();});
 it("rejects team invitation IDOR before creating accounts or sending email",async()=>{mocks.eventSalesTeam.findUnique.mockResolvedValue({active:true,managerUserId:"other"});await expect(inviteSalesMember({teamId:"hsc",userId:"outsider",name:"test",email:"test@example.com",locale:"en"})).rejects.toMatchObject({status:403});expect(mocks.user.create).not.toHaveBeenCalled();expect(mocks.token).not.toHaveBeenCalled();});
 it("does not reactivate a suspended invitee",async()=>{mocks.eventSalesTeam.findUnique.mockResolvedValue({id:"hsc",active:true,managerUserId:"manager"});mocks.user.findUnique.mockResolvedValue({id:"user",status:"SUSPENDED"});await expect(inviteSalesMember({teamId:"hsc",userId:"manager",name:"test",email:"test@example.com",locale:"en"})).rejects.toMatchObject({status:409});expect(mocks.token).not.toHaveBeenCalled();});
 it("restricts workspace lookup to explicit active memberships",async()=>{mocks.eventSalesTeam.findMany.mockResolvedValue([]);expect(await listSalesWorkspace("seller")).toEqual([]);expect(mocks.eventSalesTeam.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{active:true,OR:[{managerUserId:"seller"},{members:{some:{userId:"seller",active:true}}}]}}));});
});
