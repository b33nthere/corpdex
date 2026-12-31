# corpdex（繁體中文簡介）

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-b33nthere-corpdex-17b3a3b2/badge.svg)](https://www.tensorblock.co/mcp/servers/github-b33nthere-corpdex-17b3a3b2)

**在政府官方登記冊中查詢並驗證公司。** 涵蓋 15 個國家登記冊、全球 LEI 登記冊與歐盟 VAT 查驗。一個 API、統一的資料格式。提供程式庫（library）、命令列工具（CLI），以及供 Claude、Codex、Gemini、Cursor 等 AI 工具使用的 MCP server。

完整文件請見 [英文 README](../README.md)。

## corpdex 是什麼

每個國家都有自己的公司登記冊、自己的 API、自己的 ID 格式與欄位名稱。corpdex 把這些差異全部藏起來：

- **只使用官方資料來源。** 資料即時取自政府登記冊，不使用爬蟲或付費聚合商。
- **到處結果一致。** 無論哪個國家，公司名稱、狀態、地址、法律形式與 VAT 號碼都彙整在同一個 `Company` 物件裡。
- **安全的輸入。** ID 會先清理並離線驗證檢查碼，之後才發出任何請求。
- **一次呼叫完成驗證。** `verify()` 會檢查公司是否存在、是否仍在營運、是否處於破產程序（捷克）、名稱是否與你手上的一致、歐盟 VAT 號碼是否有效、是否列於歐盟／聯合國／OFAC 制裁名單，以及是否持有 LEI。最後回傳 pass / warn / fail 結論。
- **檢查整份供應商名單。** `corpdex verify-batch suppliers.csv --csv > report.csv` 產生一份可直接用 Excel 開啟的報告。
- **為 AI agent 而生。** MCP server 讓助理可以查證真實公司而不是猜測，並內建審核供應商與發票的提示詞。
- **小而穩健。** 零依賴、遇到忙碌的登記冊會自動重試、每個國家一個檔案。

## 安裝

```sh
npm install corpdex
```

或者完全不用安裝，直接用 `npx` 跑命令列：

```sh
npx corpdex CZ 00006947              # 查詢一家公司
npx corpdex verify CZ 00006947 --name "Ministerstvo financí"   # 驗證公司
npx corpdex TW <統一編號>           # 查詢台灣公司（統一編號）
```

## 範例

```ts
import { lookup } from "corpdex";

const company = await lookup("NO", "974 760 673");
console.log(company?.name, company?.status); // "REGISTERENHETEN I BRØNNØYSUND" "active"
```

付款前先驗證供應商：

```ts
import { verify } from "corpdex";

const r = await verify({ country: "CZ", id: "00006947", name: "Ministerstvo financí" });
r.verdict; // "pass" | "warn" | "fail"
r.checks;  // [{ check: "register", result: "pass", detail: "Found in ARES." }, …]
```

## 支援的登記冊（節錄）

| 代碼 | 國家／地區 | 登記冊 | ID |
|---|---|---|---|
| CZ | 捷克 | ARES | IČO |
| EE | 愛沙尼亞 | e-Business Register | Registrikood |
| GB | 英國 | Companies House | Company number |
| IE | 愛爾蘭 | Companies Registration Office | Company number |
| LT | 立陶宛（beta） | Register of Legal Entities | Juridinio asmens kodas |
| LV | 拉脫維亞 | Register of Enterprises | Reģistrācijas numurs |
| NO | 挪威 | Enhetsregisteret | Organisasjonsnummer |
| PL | 波蘭 | KRS | KRS number |
| SK | 斯洛伐克 | RPO | IČO |
| TW | 台灣 | 經濟部公司登記（GCIS） | 統一編號 (UBN) |
| 🌍 | 全球 | GLEIF（LEI） | LEI |
| 🇪🇺 | 歐盟 27 國 + XI | VIES（VAT 查驗） | VAT number |

## 想新增你的國家？

大約 100 行程式碼就能新增一個國家，[做法在這裡](../CONTRIBUTING.md#add-a-country)。
