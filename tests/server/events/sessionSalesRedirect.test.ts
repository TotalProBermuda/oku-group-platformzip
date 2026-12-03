import {describe,it,expect,vi,beforeEach} from "vitest";
import {NextRequest} from "next/server";
const db=vi.hoisted(()=>({eventSalesMember:{findUnique:vi.fn()},session:{findUnique:vi.fn()}}));
vi.mock("@/lib/prisma",()=>({prisma:db}));
import {GET} from "@/app/event-ticket/[code]/route";
beforeEach(()=>vi.clearAllMocks());
describe("paid session-only ticket links",()=>{
 it("never sends guests to the internal reverse-proxy host",async()=>{db.eventSalesMember.findUnique.mockResolvedValue({active:true,team:{active:true,sessionId:"jan6"}});db.session.findUnique.mockResolvedValue({id:"jan6",series:{slug:"wine-down-wednesday"}});const r=await GET(new NextRequest("https://localhost:5000/event-ticket/EVT-test"),{params:Promise.resolve({code:"EVT-test"})});expect(new URL(r.headers.get("location")!).origin).toBe(process.env.NEXT_PUBLIC_APP_URL ?? "https://www.okuhospitalitygroup.com");expect(r.headers.get("location")).not.toContain("localhost:5000");});
 it("redirects to the exact occurrence and retains the individual sales code",async()=>{db.eventSalesMember.findUnique.mockResolvedValue({active:true,team:{active:true,sessionId:"jan6"}});db.session.findUnique.mockResolvedValue({id:"jan6",series:{slug:"wine-down-wednesday"}});const r=await GET(new NextRequest("https://www.okuhospitalitygroup.com/event-ticket/EVT-test",{headers:{cookie:"oku_locale=es"}}),{params:Promise.resolve({code:"EVT-test"})});const url=new URL(r.headers.get("location")!);expect(url.pathname).toBe("/es/checkout/wine-down-wednesday");expect(url.searchParams.get("sessionId")).toBe("jan6");expect(url.searchParams.get("eventSalesCode")).toBe("EVT-test");});
 it("does not redirect revoked links",async()=>{db.eventSalesMember.findUnique.mockResolvedValue({active:false,team:{active:true,sessionId:"jan6"}});expect((await GET(new NextRequest("https://example.com/event-ticket/x"),{params:Promise.resolve({code:"x"})})).status).toBe(404);expect(db.session.findUnique).not.toHaveBeenCalled();});
});
