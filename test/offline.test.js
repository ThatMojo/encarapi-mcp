// Offline test: in-memory MCP client against the server with a fake fetch.
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";

const calls = [];
const fakeFetch = async (url) => {
  const u = new URL(url);
  calls.push(u);
  let payload;
  if (u.hostname === "api.encarapi.com" && u.pathname === "/api/catalog") {
    payload = {
      Count: 2,
      SearchResults: [
        { Id: "41000001", ManufacturerEnglish: "Hyundai", ModelEnglish: "Grandeur", BadgeEnglish: "2.5", Year: 202203, Price: 2890, Mileage: 31000, FuelTypeEnglish: "Gasoline", Photos: [{ url: "https://img/1.jpg" }], Url: "https://fem.encar.com/cars/detail/41000001" },
        { Id: "kbc:123", Source: "kbc", Manufacturer: "기아", Price: 1500, Mileage: 80000 },
        // Encar rows as the API sends them: no Url, photo as a path, Year = YYYYMM, FormYear = model year
        { Id: "43402870", Manufacturer: "Genesis", Year: 201712, FormYear: 2018, Price: 900, Photos: [{ type: "001", location: "/carpicture10/pic4340/43402870_001.jpg" }] },
        { Id: "kbc:456", Source: "kbc", Year: 201900, Price: 0 },
      ],
    };
  } else if (u.hostname === "api.chinacarapi.com" && u.pathname === "/api/enums") {
    payload = { makes: [{ id: 1, name: "BYD", nameZh: "比亚迪", count: 5 }], fuels: [], cities: [{ value: "武汉", name: "Wuhan", count: 3 }], sources: [], sorts: ["newest"] };
  } else if (u.hostname === "api.chinacarapi.com" && u.pathname === "/api/vehicle/77") {
    const body = JSON.stringify({ error: "This endpoint is not part of the free dev plan.", hint: "The 5-day trial unlocks it: https://chinacarapi.com/#pricing", plan: "sandbox" });
    return { status: 403, ok: false, text: async () => body };
  } else if (u.hostname === "api.chinacarapi.com" && u.pathname === "/api/catalog" && u.searchParams.get("make") === "Limit") {
    const body = JSON.stringify({ error: "Daily request limit of the free dev plan reached (25 requests per day).", hint: "The limit resets at 00:00 UTC.", plan: "sandbox" });
    return { status: 429, ok: false, text: async () => body };
  } else if (u.hostname === "api.chinacarapi.com") {
    payload = { total: 1, page: 1, limit: 10, results: [{ id: "9", source: "dongchedi", title: "BYD Han", make: { name: "BYD" }, price: { cny: 150000, eur: 18000 } }] };
  } else if (u.pathname === "/api/diagnosis/41192872") {
    payload = {
      listingId: "41192872", vehicleId: 41192872, diagnosisDate: "2026-10-24T00:00:00", realDiagnosisDate: "2026-10-24T00:00:00",
      items: [
        { code: "006026", name: "HOOD", result: "교환", resultCode: "REPLACEMENT" },
        { code: "006039", name: "CHECKER_COMMENT", result: "...", resultCode: null },
      ],
    };
  } else if (u.pathname === "/api/diagnosis/42967176") {
    const body = JSON.stringify({ error: "This listing has no Encar diagnosis.", diagnosisAvailable: false, listingStatus: "active", hint: "Encar has no diagnosis on record for this listing." });
    return { status: 404, ok: false, text: async () => body };
  } else if (u.pathname === "/api/history/41483842") {
    payload = {
      listingId: "41483842", vehicleId: 41485538, collectedAt: "2026-11-04T10:00:00.000Z", listingStatus: "active",
      eventCount: 2, summaryKo: "용도 변경 이력이 없는 차량이네요!",
      mileageReadings: [{ date: "2025-11-03", mileageKm: 89119, source: "inspection" }],
      ownershipPeriods: [{ from: "2023-08", to: null, region: "경기도 양주시", transferTypeKo: "매매업자 거래이전", drivenKm: 69482 }],
      flags: { rental: false, commercial: false, government: false, totalLossFloodOrTheft: false, singleOwner: true, noOwnDamageInsurance: false, recallCount: 0 },
      events: [
        { type: "inspection", date: "2025-11-03", month: "2025-11", titleKo: "자동차 검사 완료", mileageKm: 89119, inspectionType: "periodic" },
        { type: "insurance_claim", date: "2024-05", month: "2024-05", titleKo: "보험 수리", claimType: "own_damage", totalCostKrw: 1250000 },
      ],
    };
  } else if (u.pathname === "/api/history/42967176") {
    const body = JSON.stringify({ error: "This listing has no public vehicle history.", historyAvailable: false, listingStatus: "active", hint: "Encar shows no public history for this listing." });
    return { status: 404, ok: false, text: async () => body };
  } else if (u.pathname.startsWith("/api/record/")) {
    return { status: 403, ok: false, text: async () => JSON.stringify({ error: "Upgrade to Business" }) };
  } else {
    payload = { ok: true };
  }
  return { status: 200, ok: true, text: async () => JSON.stringify(payload) };
};

async function connect(opts) {
  const server = createServer({ ...opts, fetchImpl: fakeFetch });
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
  return client;
}

const client = await connect({ apiKey: "kr_key" });

const { tools } = await client.listTools();
const names = tools.map((t) => t.name).sort();
assert.deepEqual(names, [
  "chinese_filter_values", "chinese_models", "chinese_spec_fields", "find_korean_car_by_vin", "find_korean_models", "get_chinese_car", "get_chinese_car_by_url", "get_chinese_inspection", "get_chinese_specs", "get_korean_accident_record",
  "get_korean_car", "get_korean_diagnosis", "get_korean_history", "get_korean_inspection", "get_korean_truck", "korean_filter_values", "search_chinese_cars", "search_korean_cars", "search_korean_excavators", "search_korean_trucks",
]);
assert.ok(tools.every((t) => t.annotations?.readOnlyHint), "all tools are read-only");

// Korea search: compact items, KRW conversion, always English + count
const kr = await client.callTool({ name: "search_korean_cars", arguments: { manufacturer: "Hyundai", max_price: 3000, frame_clean: true } });
const krData = JSON.parse(kr.content[0].text);
assert.equal(krData.total, 2);
assert.equal(krData.results.length, 4);
assert.equal(krData.results[0].priceKRW, 28900000);
assert.equal(krData.results[0].photo, "https://img/1.jpg");
assert.equal(krData.results[1].source, "kbc");
assert.doesNotMatch(kr.content[0].text, /\n/, "compact JSON");
assert.equal(krData.results[0].year, 2022, "year is the year, not YYYYMM");
assert.equal(krData.results[0].firstRegistration, "2022-03");
assert.equal(krData.results[0].url, "https://fem.encar.com/cars/detail/41000001");
assert.equal(krData.results[1].url, undefined, "no made-up link for other sources");
assert.equal(krData.results[2].url, "https://fem.encar.com/cars/detail/43402870", "Encar rows get their listing link");
assert.equal(krData.results[2].photo, "https://ci.encar.com/carpicture10/pic4340/43402870_001.jpg", "Encar photo path becomes a full link");
assert.equal(krData.results[2].year, 2017, "registration year, the one the filters use");
assert.equal(krData.results[2].modelYear, 2018);
assert.equal(krData.results[3].year, 2019);
assert.equal(krData.results[3].firstRegistration, "2019", "month 00 = unknown");
assert.equal(krData.results[3].priceKRW, undefined, "price 0 = no price given");
const q = calls.at(-1).searchParams;
assert.equal(q.get("lang"), "en");
assert.equal(q.get("count"), "true");
assert.equal(q.get("limit"), "10");
assert.equal(q.get("frame_clean"), "true");

// lang de: passed through, the German main fields win over the *English twins
await client.callTool({ name: "search_korean_cars", arguments: { manufacturer: "Kia", lang: "de" } });
assert.equal(calls.at(-1).searchParams.get("lang"), "de");
await client.callTool({ name: "get_korean_car", arguments: { id: "42524087", lang: "ru" } });
assert.equal(calls.at(-1).searchParams.get("lang"), "ru");

// Encar diagnosis: own tool, Encar id in the path; a 404 (no diagnosis) reaches the agent as a tool error with the API text
const diag = await client.callTool({ name: "get_korean_diagnosis", arguments: { id: "41192872" } });
assert.equal(calls.at(-1).hostname, "api.encarapi.com");
assert.equal(calls.at(-1).pathname, "/api/diagnosis/41192872");
const diagData = JSON.parse(diag.content[0].text);
assert.deepEqual(diagData.items.filter((i) => i.resultCode === "REPLACEMENT").map((i) => i.name), ["HOOD"]);
const noDiag = await client.callTool({ name: "get_korean_diagnosis", arguments: { id: "42967176" } });
assert.equal(noDiag.isError, true);
assert.match(noDiag.content[0].text, /404/);
assert.match(noDiag.content[0].text, /no Encar diagnosis/);
assert.match(noDiag.content[0].text, /"diagnosisAvailable":false/);
assert.match(tools.find((t) => t.name === "get_korean_car").description, /diagnosisReport/);
assert.match(tools.find((t) => t.name === "get_korean_diagnosis").description, /REPLACEMENT/);

// Encar vehicle history: own tool, Encar id in the path; a 404 (no history) reaches the agent as a tool error with the API text
const hist = await client.callTool({ name: "get_korean_history", arguments: { id: "41483842" } });
assert.equal(calls.at(-1).hostname, "api.encarapi.com");
assert.equal(calls.at(-1).pathname, "/api/history/41483842");
const histData = JSON.parse(hist.content[0].text);
assert.equal(histData.eventCount, 2);
assert.deepEqual(histData.events.map((e) => e.type), ["inspection", "insurance_claim"]);
const noHist = await client.callTool({ name: "get_korean_history", arguments: { id: "42967176" } });
assert.equal(noHist.isError, true);
assert.match(noHist.content[0].text, /404/);
assert.match(noHist.content[0].text, /no public vehicle history/);
assert.match(noHist.content[0].text, /"historyAvailable":false/);
assert.match(tools.find((t) => t.name === "get_korean_history").description, /차량이력/);
assert.match(tools.find((t) => t.name === "get_korean_inspection").description, /kbc:<id>/);

// China search goes to the China host with the same key
const cn = await client.callTool({ name: "search_chinese_cars", arguments: { make: "BYD" } });
assert.equal(JSON.parse(cn.content[0].text).results[0].make, "BYD");
assert.equal(calls.at(-1).hostname, "api.chinacarapi.com");

// China filters are passed through with the API's parameter names
await client.callTool({
  name: "search_chinese_cars",
  arguments: { reg_year_min: 2021, reg_year_max: 2023, duplicates: "include", lang: "zh", city: "武汉", source: "che168" },
});
const cq = calls.at(-1).searchParams;
assert.equal(cq.get("reg_year_min"), "2021");
assert.equal(cq.get("reg_year_max"), "2023");
assert.equal(cq.get("duplicates"), "include");
assert.equal(cq.get("lang"), "zh");
assert.equal(cq.get("city"), "武汉");
assert.equal(cq.get("source"), "che168");

// lang ru (and zh) on search, detail and detail by link; the schema offers en, zh and ru
await client.callTool({ name: "search_chinese_cars", arguments: { make: "BYD", lang: "ru" } });
assert.equal(calls.at(-1).searchParams.get("lang"), "ru");
await client.callTool({ name: "get_chinese_car", arguments: { id: "125", lang: "ru" } });
assert.equal(calls.at(-1).pathname, "/api/vehicle/125");
assert.equal(calls.at(-1).searchParams.get("lang"), "ru");
await client.callTool({ name: "get_chinese_car_by_url", arguments: { url: "https://www.dongchedi.com/usedcar/20984385", lang: "zh" } });
assert.equal(calls.at(-1).searchParams.get("lang"), "zh");
for (const name of ["search_chinese_cars", "get_chinese_car", "get_chinese_car_by_url"]) {
  const lang = tools.find((t) => t.name === name).inputSchema.properties.lang;
  assert.deepEqual(lang.enum, ["en", "zh", "ru"], name);
  assert.match(lang.description, /make, model and trim names stay Latin/, name);
}
const badLang = await client.callTool({ name: "search_chinese_cars", arguments: { lang: "de" } });
assert.equal(badLang.isError, true, "de is Korea only");

// source on detail and inspection
await client.callTool({ name: "get_chinese_car", arguments: { id: "123", source: "che168" } });
assert.equal(calls.at(-1).pathname, "/api/vehicle/123");
assert.equal(calls.at(-1).searchParams.get("source"), "che168");
// Che168 cars only on the domestic site: own source value, passed through.
await client.callTool({ name: "search_chinese_cars", arguments: { source: "che168_domestic", make: "BYD" } });
assert.equal(calls.at(-1).searchParams.get("source"), "che168_domestic");
await client.callTool({ name: "get_chinese_car", arguments: { id: "123", source: "che168_domestic" } });
assert.equal(calls.at(-1).searchParams.get("source"), "che168_domestic");
await client.callTool({ name: "get_chinese_inspection", arguments: { id: "123", source: "dongchedi" } });
assert.equal(calls.at(-1).pathname, "/api/inspection/123");
assert.equal(calls.at(-1).searchParams.get("source"), "dongchedi");
await client.callTool({ name: "get_chinese_specs", arguments: { trimId: 62342 } });
assert.equal(calls.at(-1).pathname, "/api/specs/62342");
await client.callTool({ name: "chinese_spec_fields", arguments: { lang: "ru" } });
assert.equal(calls.at(-1).pathname, "/api/specs/fields");
assert.equal(calls.at(-1).searchParams.get("lang"), "ru");
await client.callTool({ name: "get_chinese_car", arguments: { id: "124" } });
assert.equal(calls.at(-1).searchParams.has("source"), false);
assert.equal(calls.at(-1).searchParams.has("lang"), false, "no lang unless asked");
await client.callTool({ name: "get_chinese_car_by_url", arguments: { url: "https://m.che168.com/cardetail/index?infoid=60234085" } });
assert.equal(calls.at(-1).pathname, "/api/vehicle/by-url");
assert.equal(calls.at(-1).searchParams.get("url"), "https://m.che168.com/cardetail/index?infoid=60234085");
assert.equal(calls.at(-1).searchParams.has("lang"), false);

// Chinese filter values: compact JSON, optionally one list
const en = await client.callTool({ name: "chinese_filter_values", arguments: {} });
assert.equal(calls.at(-1).pathname, "/api/enums");
assert.equal(JSON.parse(en.content[0].text).makes[0].name, "BYD");
assert.doesNotMatch(en.content[0].text, /\n/, "compact JSON");
const cities = JSON.parse((await client.callTool({ name: "chinese_filter_values", arguments: { list: "cities" } })).content[0].text);
assert.deepEqual(Object.keys(cities), ["cities"]);
assert.equal(cities.cities[0].value, "武汉");

// Plan gate (403) and daily limit (429): the API text reaches the agent as is
const gated = await client.callTool({ name: "get_chinese_car", arguments: { id: "77" } });
assert.equal(gated.isError, true);
assert.equal(gated.content[0].text, "This endpoint is not part of the free dev plan. The 5-day trial unlocks it: https://chinacarapi.com/#pricing");
const limited = await client.callTool({ name: "search_chinese_cars", arguments: { make: "Limit" } });
assert.equal(limited.isError, true);
assert.equal(limited.content[0].text, "Daily request limit of the free dev plan reached (25 requests per day). The limit resets at 00:00 UTC.");

// API errors become tool errors with the upgrade hint
const rec = await client.callTool({ name: "get_korean_accident_record", arguments: { id: "41000001" } });
assert.equal(rec.isError, true);
assert.match(rec.content[0].text, /Upgrade to Business/);

// A slow API becomes a readable tool error (every call carries a timeout signal)
const slow = createServer({
  apiKey: "kr_key",
  fetchImpl: async (_url, init) => {
    assert.ok(init.signal instanceof AbortSignal, "timeout signal on every API call");
    throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
  },
});
const [slowC, slowS] = InMemoryTransport.createLinkedPair();
const slowClient = new Client({ name: "test", version: "0" });
await Promise.all([slow.connect(slowS), slowClient.connect(slowC)]);
const timedOut = await slowClient.callTool({ name: "korean_filter_values", arguments: {} });
assert.equal(timedOut.isError, true);
assert.match(timedOut.content[0].text, /did not answer within \d+ seconds/);

// No key at all (a directory listing the tools): the server starts, tools are listed, calls explain what is missing
const noKey = await connect({});
assert.equal((await noKey.listTools()).tools.length, 20);
const noKeyCall = await noKey.callTool({ name: "search_chinese_cars", arguments: {} });
assert.equal(noKeyCall.isError, true);
assert.match(noKeyCall.content[0].text, /CHINACARAPI_KEY/);

// China-only key: Korean tools explain what is missing
const cnOnly = await connect({ chinaKey: "cn_key" });
const miss = await cnOnly.callTool({ name: "search_korean_cars", arguments: {} });
assert.equal(miss.isError, true);
assert.match(miss.content[0].text, /ENCARAPI_KEY/);

// China brand: China tools listed first, China instructions; Korea brand unchanged
const cnBrand = createServer({ chinaKey: "cn_key", fetchImpl: fakeFetch, brand: "china" });
const [ct, st] = InMemoryTransport.createLinkedPair();
const cnClient = new Client({ name: "test", version: "0" });
await Promise.all([cnBrand.connect(st), cnClient.connect(ct)]);
assert.equal(cnClient.getServerVersion().name, "chinacarapi");
assert.match(cnClient.getInstructions(), /^Live used car listings from China/);
assert.match(cnClient.getInstructions(), /chinese_filter_values/);
const cnTools = (await cnClient.listTools()).tools.map((t) => t.name);
assert.equal(cnTools[0], "search_chinese_cars");
assert.equal(cnTools.length, 20);
assert.equal(tools[0].name, "search_korean_cars");
assert.equal(client.getServerVersion().name, "encarapi");

console.log("encarapi-mcp offline tests: OK");
process.exit(0);
