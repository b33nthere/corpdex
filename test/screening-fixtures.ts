// Invented sanctions-list and insolvency-register samples, in the official formats. No real entries.
import { SANCTIONS_SOURCES } from "../src/sanctions.js";

const EU_HEAD = [
  "fileGenerationDate", "Entity_LogicalId", "Entity_EU_ReferenceNumber", "Entity_SubjectType_ClassificationCode",
  "Entity_Regulation_Programme", "NameAlias_WholeName", "Identification_Number", "Identification_CountryIso2Code",
].join(";");

export const euCsv = [
  "﻿" + EU_HEAD,
  "01/06/2026;9001;EU.9001.01;enterprise;XYZ;Fictional Trading LLC;;",
  "01/06/2026;9001;EU.9001.01;enterprise;XYZ;Фиктивная торговля;;",
  "01/06/2026;9001;EU.9001.01;enterprise;XYZ;;99999994;CZ",
  '01/06/2026;9002;EU.9002.01;enterprise;XYZ;"Imaginary Shipping; Co";;',
  "01/06/2026;9003;EU.9003.01;person;XYZ;Jane Example;;",
  "01/06/2026;9004;EU.9004.01;enterprise;XYZ;Фиктивный банк;;",
  "01/06/2026;9004;EU.9004.01;enterprise;XYZ;Fictive Bank;;",
].join("\r\n");

export const unXml = `<?xml version="1.0"?><CONSOLIDATED_LIST><INDIVIDUALS><INDIVIDUAL><FIRST_NAME>JOHN</FIRST_NAME><SECOND_NAME>EXAMPLE</SECOND_NAME></INDIVIDUAL></INDIVIDUALS><ENTITIES>
<ENTITY><DATAID>1</DATAID><FIRST_NAME>IMAGINARY FRONT &amp; PARTNERS</FIRST_NAME><UN_LIST_TYPE>XX</UN_LIST_TYPE><REFERENCE_NUMBER>XXe.001</REFERENCE_NUMBER>
<ENTITY_ALIAS><QUALITY>a.k.a.</QUALITY><ALIAS_NAME>IFP GROUP</ALIAS_NAME></ENTITY_ALIAS></ENTITY>
</ENTITIES></CONSOLIDATED_LIST>`;

export const ofacSdn = [
  '101,"MADE-UP HOLDINGS LIMITED",-0- ,"EXAMPLE-EO] [EXAMPLE2",-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ',
  '102,"DOE, JOHN","individual","EXAMPLE-EO",-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ',
  '103,"EXAMPLE VESSEL","vessel","EXAMPLE-EO",-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ',
].join("\r\n");
export const ofacAlt = '101,201,"aka","MUH TRADING",-0- \r\n';

export const isirNone =
  `<?xml version='1.0' encoding='UTF-8'?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><ns2:getIsirWsCuzkDataResponse xmlns:ns2="http://isirws.cca.cz/types/">` +
  `<stav><kodChyby>WS2</kodChyby><textChyby>Prázdný výsledek</textChyby></stav></ns2:getIsirWsCuzkDataResponse></soap:Body></soap:Envelope>`;

const isirData = (state: string, extra = "") =>
  `<data><ic>12345679</ic><cisloSenatu>1</cisloSenatu><druhVec>INS</druhVec><bcVec>1234</bcVec><rocnik>2026</rocnik>` +
  `<nazevOrganizace>Krajský soud v Příkladově</nazevOrganizace><nazevOsoby>Ukázková pekárna s.r.o.</nazevOsoby>` +
  `<druhStavKonkursu>${state}</druhStavKonkursu><urlDetailRizeni>https://isir.justice.cz/isir/ueu/evidence_upadcu_detail.do?id=EXAMPLE</urlDetailRizeni>` +
  `<datumPmZahajeniUpadku>2026-03-01Z</datumPmZahajeniUpadku>${extra}</data>`;

export const isirFound = (...states: string[]) =>
  `<?xml version='1.0' encoding='UTF-8'?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><ns2:getIsirWsCuzkDataResponse xmlns:ns2="http://isirws.cca.cz/types/">` +
  states.map((s) => isirData(s)).join("") +
  `<stav><pocetVysledku>${states.length}</pocetVysledku></stav></ns2:getIsirWsCuzkDataResponse></soap:Body></soap:Envelope>`;
export const isirEnded = isirFound("KONKURS").replace("</data>", "<datumPmUkonceniUpadku>2026-05-01Z</datumPmUkonceniUpadku></data>");

export const ISIR = "https://isir.justice.cz:8443/isir_cuzk_ws/IsirWsCuzkService";
export const OFAC_ALT = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/ALT.CSV";

/** fakeFetch routes for all three sanctions lists and an ISIR answer of "nothing found". */
export const screeningRoutes = () => ({
  [SANCTIONS_SOURCES.EU.url]: { body: euCsv },
  [SANCTIONS_SOURCES.UN.url]: { body: unXml },
  [SANCTIONS_SOURCES.OFAC.url]: { body: ofacSdn },
  [OFAC_ALT]: { body: ofacAlt },
  [ISIR]: { body: isirNone },
});
