# ISZTAR4 REST API Documentation

Poland's Integrated Tariff Information System (ISZTAR4), maintained by the Customs Department of the Ministry of Finance, exposes a public REST API returning JSON data about EU customs tariffs, commodity codes, duty rates, quotas, and geographic areas.

**Base URL:** `https://ext-isztar4.mf.gov.pl/tariff/rest`

**Authentication:** None required (public API)

**Response format:** JSON (JSON API 1.0 standard)

**Languages:** `EN`, `PL`, `FR`, `DE` (default: `PL`)

**Date format:** `YYYY-MM-DD` (defaults to current date when omitted)

---

## Endpoints

### 1. Goods Nomenclature Codes

Returns a paginated, hierarchical tree of valid HS/CN commodity codes with descriptions for a given date.

```
GET /tariff/rest/goods-nomenclature/codes
```

| Parameter  | Required | Type   | Description                                      |
|------------|----------|--------|--------------------------------------------------|
| `date`     | No       | String | Date in `YYYY-MM-DD` format. Defaults to today.  |
| `language` | No       | String | `EN`, `PL`, `FR`, or `DE`. Defaults to `PL`.     |
| `page`     | No       | Number | Page number for pagination. Defaults to `1`.      |

**Example request:**

```
GET https://ext-isztar4.mf.gov.pl/tariff/rest/goods-nomenclature/codes?date=2026-04-09&language=EN&page=1
```

**Example response:**

```json
{
  "description": "Section I - Live animals; animal products",
  "subgroup": [
    {
      "description": "LIVE ANIMALS",
      "subgroup": [
        {
          "description": "Live horses, asses, mules and hinnies",
          "subgroup": [
            {
              "description": "- Horses",
              "subgroup": [
                {
                  "code": "0101210000",
                  "description": "- - Pure-bred breeding animals"
                },
                {
                  "code": "010129",
                  "description": "- - Other",
                  "subgroup": [
                    {
                      "code": "0101291000",
                      "description": "- - - For slaughter"
                    },
                    {
                      "code": "0101299000",
                      "description": "- - - Other"
                    }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

**Response structure:**

The response is a recursive tree. Each node contains:

| Field         | Type     | Description                                          |
|---------------|----------|------------------------------------------------------|
| `description` | String   | Human-readable description of the section/chapter/code |
| `code`        | String   | Commodity code (only on leaf or intermediate nodes)   |
| `subgroup`    | Array    | Child nodes (omitted on leaf nodes)                   |

Codes can be 4, 6, 8, or 10 digits. Leaf nodes with 10-digit codes are the most specific classification level.

---

### 2. Goods Nomenclature Measures

Returns all tariff measures (duties, preferences, suspensions, quotas) and non-tariff measures (prohibitions, restrictions, required certificates) for a specific commodity code.

```
GET /tariff/rest/goods-nomenclature/measures
```

| Parameter          | Required | Type   | Description                                                     |
|--------------------|----------|--------|-----------------------------------------------------------------|
| `nomenclatureCode` | **Yes**  | String | 10-digit commodity code. Pad shorter codes with trailing zeros. |
| `date`             | No       | String | Date in `YYYY-MM-DD` format. Defaults to today.                |
| `language`         | No       | String | `EN`, `PL`, `FR`, or `DE`. Defaults to `PL`.                   |

**Example request:**

```
GET https://ext-isztar4.mf.gov.pl/tariff/rest/goods-nomenclature/measures?nomenclatureCode=0101210000&date=2026-04-09&language=EN
```

**Example response:**

```json
{
  "nomenclature": {
    "code": "0101210000",
    "description": "Section I - Live animals; animal products: LIVE ANIMALS: Live horses, asses, mules and hinnies: - Horses: - - Pure-bred breeding animals",
    "footnotes": [
      {
        "code": "NC018",
        "description": "Entry under this subheading is subject to conditions..."
      }
    ],
    "groups": [
      { "code": "M210000" }
    ],
    "supplementaryUnit": "p/st"
  },
  "tariffMeasures": [
    {
      "country": {
        "code": "ERGA OMNES",
        "description": "ERGA OMNES",
        "group": true
      },
      "description": "Third country duty",
      "dutyAmount": "0%",
      "dutyAmountWithCodes": "0%",
      "footnotes": [
        {
          "code": "CD734",
          "description": "The conventional rate of duty could only be requested if..."
        }
      ],
      "regulation": {
        "abbreviation": "R1006/11",
        "code": "R1110060",
        "link": "http://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX:32011R1006&rid=1"
      },
      "measureConditions": {
        "conditions": [
          {
            "code": "B001",
            "description": "Presentation of a certificate/licence/document: C074",
            "action": "Apply the mentioned duty"
          }
        ],
        "additionalInformations": [
          {
            "code": "C074",
            "description": "Zootechnical certificate (Regulation (EU) 2016/1012, Article 37)"
          }
        ]
      }
    }
  ],
  "nonTariffMeasures": [
    {
      "country": {
        "code": "ERGA OMNES",
        "description": "ERGA OMNES",
        "group": true
      },
      "description": "Import control - CITES",
      "measureConditions": {
        "conditions": [
          {
            "code": "B001",
            "description": "Presentation of a certificate/licence/document: C400",
            "action": "Import/export allowed after control"
          }
        ],
        "additionalInformations": [
          {
            "code": "C400",
            "description": "CITES permit (Regulation (EC) No 338/97, Articles 4 and 5)"
          }
        ]
      }
    }
  ]
}
```

**Response structure:**

| Field                | Type   | Description                                                       |
|----------------------|--------|-------------------------------------------------------------------|
| `nomenclature`       | Object | Code metadata: description, footnotes, groups, supplementary unit |
| `tariffMeasures`     | Array  | Duty rates, preferences, suspensions, quotas                      |
| `nonTariffMeasures`  | Array  | Prohibitions, restrictions, required certificates                 |

**Tariff measure object:**

| Field                 | Type   | Description                                                  |
|-----------------------|--------|--------------------------------------------------------------|
| `country`             | Object | Country/group the measure applies to                         |
| `country.code`        | String | ISO country code or group code (e.g. `ERGA OMNES`, `EBA`)   |
| `country.group`       | Bool   | `true` if this is a country group, `false` for single country |
| `excludedCountries`   | Array  | Countries excluded from a group-level measure (optional)     |
| `description`         | String | Measure type: `Third country duty`, `Tariff preference`, `Additional duties`, etc. |
| `dutyAmount`          | String | Duty rate (e.g. `0%`, `50%`, `12.8%`)                       |
| `dutyAmountWithCodes` | String | Duty rate including any additional code references           |
| `footnotes`           | Array  | Regulatory footnotes with `code` and `description`           |
| `regulation`          | Object | EU regulation reference with `abbreviation`, `code`, `link`  |
| `measureConditions`   | Object | Required conditions and documents (optional)                 |

**Measure conditions object:**

| Field                    | Type  | Description                                              |
|--------------------------|-------|----------------------------------------------------------|
| `conditions`             | Array | List of conditions with `code`, `description`, `action`  |
| `additionalInformations` | Array | Certificate/document details with `code`, `description`  |

---

### 3. Quota — All Periods

Returns the full history of validity periods for a specific tariff quota.

```
GET /tariff/rest/quota/all-periods
```

| Parameter     | Required | Type   | Description                    |
|---------------|----------|--------|--------------------------------|
| `quotaNumber` | **Yes**  | String | 6-character quota identifier.  |

**Example request:**

```
GET https://ext-isztar4.mf.gov.pl/tariff/rest/quota/all-periods?quotaNumber=090090
```

**Example response:**

```json
{
  "quotaNumber": "090090",
  "quotas": [
    {
      "originCountrys": [
        {
          "code": "US",
          "description": "United States",
          "group": false
        }
      ],
      "startDate": "2026-01-01",
      "endDate": "2026-12-31",
      "detailsLink": "/tariff/rest/quota/details?quotaNumber=090090&date=2026-04-09"
    },
    {
      "originCountrys": [
        {
          "code": "US",
          "description": "United States",
          "group": false
        }
      ],
      "startDate": "2025-01-01",
      "endDate": "2025-12-31",
      "detailsLink": "/tariff/rest/quota/details?quotaNumber=090090&date=2025-04-09"
    }
  ]
}
```

**Response structure:**

| Field                       | Type   | Description                                    |
|-----------------------------|--------|------------------------------------------------|
| `quotaNumber`               | String | Quota identifier                               |
| `quotas`                    | Array  | List of quota periods                          |
| `quotas[].originCountrys`   | Array  | Origin countries with `code`, `description`, `group` |
| `quotas[].startDate`        | String | Period start date (`YYYY-MM-DD`)               |
| `quotas[].endDate`          | String | Period end date (`YYYY-MM-DD`)                 |
| `quotas[].detailsLink`      | String | Relative URL to fetch full details for this period |

---

### 4. Quota — Details

Returns detailed information about a specific tariff quota, including balance, status history, and associated commodity codes.

```
GET /tariff/rest/quota/details
```

| Parameter     | Required | Type   | Description                                     |
|---------------|----------|--------|-------------------------------------------------|
| `quotaNumber` | **Yes**  | String | 6-character quota identifier.                   |
| `date`        | No       | String | Date in `YYYY-MM-DD` format. Defaults to today. |
| `language`    | No       | String | `EN`, `PL`, `FR`, or `DE`. Defaults to `PL`.    |

**Example request:**

```
GET https://ext-isztar4.mf.gov.pl/tariff/rest/quota/details?quotaNumber=090090&date=2026-04-09&language=EN
```

**Example response:**

```json
{
  "quotaNumber": "090090",
  "originCountrys": [
    {
      "code": "US",
      "description": "United States",
      "group": false
    }
  ],
  "startDate": "2026-01-01",
  "endDate": "2026-12-31",
  "quantityStartValue": "10000000.000kg",
  "maximumPrecision": "3",
  "criticalStatus": "No",
  "balance": "10000000.000kg",
  "importedAmountAwaitingAllocation": "10000000.000kg",
  "statuses": [
    {
      "eventDate": "2026-01-01",
      "changeDate": "2026-01-01",
      "eventType": "Open",
      "startDate": "2026-01-01",
      "endDate": "2026-12-31",
      "criticalState": "No"
    }
  ],
  "associatedNomenclatureCodes": [
    {
      "code": "2303101110",
      "description": "corn gluten"
    }
  ]
}
```

**Response structure:**

| Field                              | Type   | Description                                      |
|------------------------------------|--------|--------------------------------------------------|
| `quotaNumber`                      | String | Quota identifier                                 |
| `originCountrys`                   | Array  | Eligible origin countries                        |
| `startDate` / `endDate`           | String | Quota validity period                            |
| `quantityStartValue`              | String | Initial quota volume with unit (e.g. `10000000.000kg`) |
| `maximumPrecision`                | String | Decimal precision for quantities                 |
| `criticalStatus`                  | String | Whether quota is in critical state (`Yes`/`No`)  |
| `balance`                          | String | Remaining quota balance with unit                |
| `importedAmountAwaitingAllocation` | String | Amount pending allocation                        |
| `statuses`                         | Array  | Status change history                            |
| `statuses[].eventType`            | String | Event type: `Open`, `Critical`, `Exhausted`, etc.|
| `associatedNomenclatureCodes`     | Array  | Linked commodity codes with `code`, `description`|

---

### 5. Meursing Codes

Searches Meursing additional codes describing agricultural product composition (sucrose, starch, milk fat, milk protein content).

```
GET /tariff/rest/meursing/codes
```

| Parameter        | Required | Type   | Description                 |
|------------------|----------|--------|-----------------------------|
| `additionalCode` | **Yes**  | String | Meursing code identifier.   |

**Example request:**

```
GET https://ext-isztar4.mf.gov.pl/tariff/rest/meursing/codes?additionalCode=7000
```

---

### 6. Geographic Area Details

Returns information about a country or country group, including member countries of a group.

```
GET /tariff/rest/geographic-area/details
```

| Parameter          | Required | Type   | Description                              |
|--------------------|----------|--------|------------------------------------------|
| `countryGroupCode` | **Yes**  | String | Country code or country group code.      |

**Example request:**

```
GET https://ext-isztar4.mf.gov.pl/tariff/rest/geographic-area/details?countryGroupCode=EBA
```

---

## Common Patterns

### Pagination

The `/goods-nomenclature/codes` endpoint uses pagination. Each page returns one section of the tariff nomenclature (e.g. page 1 = Section I: Live animals). Increment the `page` parameter to retrieve subsequent sections.

### Country codes and groups

Measures reference either individual ISO country codes (`US`, `GB`, `IL`) or country group codes:

| Group Code    | Description                                                     |
|---------------|-----------------------------------------------------------------|
| `ERGA OMNES`  | All countries (default/third-country rate)                      |
| `EBA`         | GSP-EBA (Everything But Arms — least-developed countries)       |
| `CARI`        | CARIFORUM states                                                |
| `ESA`         | Eastern and Southern Africa states                              |

Some group-level measures include an `excludedCountries` array listing exceptions.

### Duty amounts

Duty rates are returned as strings and can take several forms:

| Format                  | Example                    | Meaning                              |
|-------------------------|----------------------------|--------------------------------------|
| Percentage              | `0%`, `12.8%`, `50%`      | Ad valorem duty                      |
| Specific amount         | `131.20EUR/100kg`          | Specific duty per unit               |
| Mixed                   | `6.4% + 131.20EUR/100kg`  | Combined ad valorem + specific       |
| With Meursing component | `EA` suffix                | Includes agricultural component      |

### Regulation references

Every measure links to its legal basis:

```json
{
  "abbreviation": "R1006/11",
  "code": "R1110060",
  "link": "http://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX:32011R1006&rid=1"
}
```

The `link` field points to the full regulation text on EUR-Lex.

### Supplementary units

The `nomenclature.supplementaryUnit` field indicates the measurement unit required for customs declarations:

| Code    | Meaning          |
|---------|------------------|
| `p/st`  | Per piece/item   |
| `kg`    | Kilogram         |
| `l`     | Litre            |

---

## Error Handling

| Scenario                | Behavior                                         |
|-------------------------|--------------------------------------------------|
| Invalid commodity code  | Returns empty or minimal response                |
| Missing required param  | Returns error message                            |
| Invalid date format     | Falls back to current date                       |
| Unknown language code   | Falls back to `PL`                               |

---

## Rate Limits

No documented rate limits. The API is public and does not require API keys or authentication. Use responsibly.

---

## Official Resources

- **Tariff browser (HTML):** https://ext-isztar4.mf.gov.pl/taryfa_celna/Browser
- **API docs page (Polish only):** https://ext-isztar4.mf.gov.pl/taryfa_celna/json-api?lang=PL
- **Technical XML spec (v3.60):** available from [PUESC](https://puesc.gov.pl/uslugi/uslugi-sieciowe-informacje-i-specyfikacje/system-isztar4)
- **Open data registry:** https://dane.gov.pl/pl/dataset/2694,isztar4-api-taryfa-celna
