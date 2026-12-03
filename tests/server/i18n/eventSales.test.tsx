import React from "react";
import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {LocaleContext} from "@/components/i18n/LocaleProvider";
import EventSalesWorkspace from "@/components/account/EventSalesWorkspace";
import {translations} from "@/i18n/translationsData";
describe("event sales localization",()=>{for(const locale of ["en","es","pt"] as const)it(`renders ${locale} provisioning and sales help`,()=>{const html=renderToStaticMarkup(<LocaleContext.Provider value={{locale,t:()=>""}}><EventSalesWorkspace admin/></LocaleContext.Provider>);for(const key of ["title","noCommission","setup","organisation","managerEmail","createManager","setupHelp","configure"] as const)expect(html).toContain(renderToStaticMarkup(<>{translations[locale].eventSales[key]}</>));});});
