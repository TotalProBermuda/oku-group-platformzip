import {expect,it} from "vitest";
import {firstVisitLocalePath} from "@/i18n/localeNavigation";
for(const locale of ["en","es","pt"] as const)it(`preserves event and seller attribution on first visit in ${locale}`,()=>{
 const query="?sessionId=jan6&eventSalesCode=EVT-partner";
 expect(firstVisitLocalePath("/en/checkout/wine-down-wednesday",locale,query,"#tickets")).toBe(`/${locale}/checkout/wine-down-wednesday${query}#tickets`);
 expect(firstVisitLocalePath("/",locale)).toBe(`/${locale}`);
});
