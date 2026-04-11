/**
 * Plain-text transcriptions of the sample shipping documents in .ai/prd/samples/.
 * Used by AI integration tests (*.ai-test.ts) that call the real LLM.
 */

export interface DocumentSample {
  label: string
  text: string
}

// ── Bills of Lading ──────────────────────────────────────────────────────

export const BILL_OF_LADING_SAMPLES: DocumentSample[] = [
  {
    label: 'Set 1 — FAW chassis (6 units)',
    text: `BILL OF LADING
SET 1
B/L No.: SZSY26010596

Shipper: Seller Set 1 [Changchun, China]
Carrier: Shenzhen Shengyang Int'l Freight Forwarding Co., Ltd.
Type: Combined Transport / Port to Port ORIGINAL

Consignee: Buyer Set 1 46, Vintera Street, Office 2.24 69015,
Zaporizhzhya, Ukraine
For delivery of goods apply to: Freight Agent Set 1 Copenhagen, Denmark

Notify Party: Same as Consignee

Place of Receipt: Qingdao, China
Port of Loading: Qingdao, China
Vessel / Voyage: OOCL FINLAND / 007W
Port of Discharge: Gdansk
Place of Delivery: Gdansk

Container No. / Seal No. | No. of Containers | Description of Goods | Gross Weight (KGS) | Measurement (CBM)
SEGU7614252 / OOLKWV7666 | 3 x 40'FR | SHIPPER'S LOAD & COUNT & SEAL | 33,600.000 | 367.860
SEGU7675155 / OOLKWP2181 |           | 3x40'FR (FCL) S.T.C. CY-CY
TEXU8950713 / OOLKWN8847 |           | 6 UNITS FAW 4x2 CHASSIS
                          |           | Model: CA5181P28K2L4E5A80
                          |           |
                          |           | VIN/ENGINE:
                          |           | LFNAHUMG6TAB98329 / 54244730
                          |           | LFNAHUMG2TAB98330 / 54244721
                          |           | LFNAHUMG4TAB98331 / 54244728
                          |           | LFNAHUMG6TAB98332 / 54244726
                          |           | LFNAHUMG8TAB98333 / 54244733
                          |           | LFNAHUMGXTAB98334 / 54244727
                          |           |
                          |           | Marks & Nos: N/M

Total No. of Containers (in words): TOTAL: SAY THREE (3) CONTAINERS / SIX (6) UNITS ONLY
Freight and Charges: FREIGHT COLLECT
Place and Date of Issue: SHENZHEN, FEB. 06, 2026
No. of Original B/L: THREE (3)
Shipped on Board Date: Feb. 06, 2026

Signed for Carrier as Agent`,
  },
  {
    label: 'Set 2 — SITRAK trucks (2 units)',
    text: `BILL OF LADING FOR OCEAN TRANSPORT OR MULTIMODAL TRANSPORT
SET 2
B/L No.: 263535317 | SCAC: MAEU

Shipper: Seller Set 2 [Jinan, Shandong, China]
Booking No.: 263535317 Carrier: Maersk A/S

Consignee: Buyer Set 2 18 Jana Dantyszka Street, 02-054 Warsaw, Poland
Notify Party: Buyer Set 2 18 Jana Dantyszka Street, 02-054 Warsaw, Poland

Vessel / Voyage No.: MARIBO MAERSK / 602W
Port of Loading: Qingdao, China
Port of Discharge: Gdansk
Place of Issue: Copenhagen

Container No. / Seal No. | Qty | Description of Goods | Weight (KGS) | Measurement (CBM)
MAEU3473196              | 2 UNITS | 1 Container Said to Contain 2 UNITS | 17,800.000 | 139.3990
40 FLAT 9'6"             |         |
                         |         | SITRAK C7H 4X2 TRACTOR TRUCK
                         |         | Model: ZZ4186V391HE1B - 1 UNIT
                         |         | VIN: LZZ7CCWD8SC746117
                         |         | Engine: 251217006587
                         |         |
                         |         | SITRAK C7H 6X4 GRAIN CHASSIS
                         |         | Model: ZZ3256V464ME - 1 UNIT
                         |         | VIN: LZZ8DMVF5SC740964
                         |         | Engine: 251217210357
                         |         |
                         |         | CARGO IN TRANSIT TO UKRAINE
                         |         | FREIGHT PREPAID
                         |         | Marks & Nos: N/M

Total Containers (in words): 1 CONTAINER ONLY
Freight: FREIGHT PREPAID
Date of Issue: Copenhagen, January 14, 2026
Shipped on Board: January 14, 2026
No. of Original B/L: THREE/3

Signed for the Carrier Maersk A/S as Agent`,
  },
  {
    label: 'Set 5 — Tyres (24 sets)',
    text: `BILL OF LADING FOR OCEAN TRANSPORT OR MULTIMODAL TRANSPORT
SET 5
B/L No.: 265168912 | SCAC: MAEU | Booking No.: 265168912

Shipper: Seller Set 5 [Tokyo, Japan]
Carrier: Maersk A/S Svc Contract: 294961532

Consignee: Buyer Set 5 Ukraine 50095, Dnepropetrovsk Region
Kryvyi Rih, 1 Ordzhonikidze Street
Notify Party: Buyer Set 5 (Same as consignee)

Vessel / Voyage No.: MAERSK NESNA / 606S
Port of Loading: MOJI PORT, JAPAN
Port of Discharge: GDANSK, POLAND
Place of Issue: Tokyo

Container No. / Seal No. | Qty | Description of Goods | Weight (KGS) | Measurement (CBM)
MAEU4134448 / ML-JP0367223 | 24 SETS | SHIPPED ON BOARD MAERSK NESNA 606S | 56,167.000 | 191.160
MAEU4106507 / ML-JP0367204 | (3      | ON 2026-02-10 AT MOJI PORT, JAPAN
MAEU4049979 / ML-JP0371580 | containers) |
(3 x 40 OPEN 9'6")        |         | 3 containers said to contain 24 SETS
                           |         | TYRES
                           |         | INVOICE NO. 5GA00164
                           |         | HS CODE: 4011.80
                           |         | THE CONTRACT NO. 2123 DATED 06.12.2024
                           |         | SPECIFICATION NO. 4 DATED 26.12.2025
                           |         |
                           |         | THE CARGO IS IN TRANSIT TO
                           |         | KRYVYI RIH, UKRAINE
                           |         |
                           |         | Marks & Nos: N/M

Carrier's Receipt (Total containers): 3 CONTAINERS
Freight: FREIGHT PREPAID (SHIPPER'S LOAD, STOW, WEIGHT AND COUNT)
Place and Date of Issue: Tokyo, 2026-02-10
Shipped on Board Date (Local Time): 2026-02-10
No. of Original B/L: 1/THREE
Agent at Destination: Maersk Polska Sp. z o.o., ul. Postepu 18B, 02-676 Warsaw, Poland

Signed for the Carrier Maersk A/S as Agent`,
  },
]

/**
 * Set 4 is a Waybill — structurally similar to a B/L but titled
 * "WAYBILL - NON NEGOTIABLE". The classifier may return bill_of_lading
 * (functionally equivalent for customs) or unknown.
 */
export const WAYBILL_SAMPLE: DocumentSample = {
  label: 'Set 4 — JCB wheel loaders (waybill)',
  text: `WAYBILL - NON NEGOTIABLE
SET 4
Waybill No.: AMC2491222 | Voyage: 0PEETW1MA

Shipper: Seller Set 4 [Pune, India]
Carrier: CMA CGM S.A. Heavyline India Business Unit - II

Consignee: Buyer Set 4 04086 Kyiv, Ukraine
Notify Party: Buyer Set 4 04086 Kyiv, Ukraine

Vessel: APL BARCELONA (Voyage: 0PEETW1MA)
Port of Loading: NHAVA SHEVA (Mumbai)
Port of Discharge: GDANSK
Freight to be Paid At: MUMBAI - FREIGHT PREPAID

Container No. / Seal No. | No. of Packages | Description of Goods | Gross Weight (KGS) | Measurement (CBM)
SEGU7625046              | 1 x 40FF        | NEW JCB 455ZX WHEEL LOADER SHOVEL | 17,900.000 | 50.000
SEAL: NA                 | 1 PACKAGE       | ACCESSORIES: (GREASE GUN)
                         |                 | CHASSIS NO: PUN455ZXKT3597405
                         |                 | ENGINE NO: U3273924
                         |                 | HS CODE: 8429 51 00
                         |                 | NET WEIGHT: 17,900.000 KGS
                         |                 | FREIGHT PREPAID
                         |                 | Oversize: Height 143cm, Left 22cm, Right 22cm

CRXU7686375              | 1 x 40FF        | NEW JCB 455ZX WHEEL LOADER SHOVEL | 17,900.000 | 50.000
SEAL: NA                 | 1 PACKAGE       | ACCESSORIES: (GREASE GUN)
                         |                 | CHASSIS NO: PUN455ZXJT3597406
                         |                 | ENGINE NO: U2713825
                         |                 | HS CODE: 8429 51 00
                         |                 | NET WEIGHT: 17,900.000 KGS
                         |                 | FREIGHT PREPAID
                         |                 | Oversize: Height 143cm, Left 22cm, Right 22cm

TOTAL: 2 PACKAGES | 2 CONTAINERS | 35,800.000 (Cargo) + 10,200 (Tare) | 100.000

Place and Date of Issue: MUMBAI, 06 FEB 2026
Shipped on Board: APL BARCELONA - 06-FEB-2026
No. of Original Waybills: ZERO (0) - Non Negotiable
Discharge Port Agent: CMA CGM POLSKA SP Z OO, ul. Polska 13A, Gdynia, Poland

SIGNED FOR THE CARRIER CMA CGM S.A. BY CMA CGM Agencies (India) Pvt Ltd as agents for the carrier`,
}

// ── Commercial Invoices ──────────────────────────────────────────────────

export const COMMERCIAL_INVOICE_SAMPLES: DocumentSample[] = [
  {
    label: 'Set 1 — FAW chassis (6 units, USD)',
    text: `COMMERCIAL INVOICE
SET 1

Seller (Set 1): Seller Set 1 [China]
INVOICE NO.: 25FAWT1701E02-1/2/3 DATE: February 03, 2026
TRADE TERMS: FOB QINGDAO Contract: Set 1 Contract from 10 December 2025

Buyer: Buyer Set 1 46, Vintera Street, Office 2.24, 69015
Zaporizhzhya, Ukraine
TO: Gdansk, Poland Terms of payment: 100% prepayment before delivery

GOODS DESCRIPTION

Container | VIN | Engine No. | Description | Unit Price (USD) | Qty | Amount (USD)
SEGU7614252 | LFNAHUMG6TAB98329 | 54244730 | FAW 4x2 Chassis Model: CA5181P28K2L4E5A80 Wheel base 4300mm | 30,700.00 | 1 | 30,700.00
SEGU7614252 | LFNAHUMG2TAB98330 | 54244721 | FAW 4x2 Chassis Model: CA5181P28K2L4E5A80 Wheel base 4300mm | 30,700.00 | 1 | 30,700.00
SEGU7675155 | LFNAHUMG4TAB98331 | 54244728 | FAW 4x2 Chassis Model: CA5181P28K2L4E5A80 Wheel base 4300mm | 30,700.00 | 1 | 30,700.00
SEGU7675155 | LFNAHUMG6TAB98332 | 54244726 | FAW 4x2 Chassis Model: CA5181P28K2L4E5A80 Wheel base 4300mm | 30,700.00 | 1 | 30,700.00
TEXU8950713 | LFNAHUMG8TAB98333 | 54244733 | FAW 4x2 Chassis Model: CA5181P28K2L4E5A80 Wheel base 4300mm | 30,700.00 | 1 | 30,700.00
TEXU8950713 | LFNAHUMGXTAB98334 | 54244727 | FAW 4x2 Chassis Model: CA5181P28K2L4E5A80 Wheel base 4300mm | 30,700.00 | 1 | 30,700.00

TOTAL | 6 | USD 184,200.00

SAY: ONE HUNDRED EIGHTY-FOUR THOUSAND TWO HUNDRED US DOLLARS ONLY.

Signed by: Seller Set 1`,
  },
  {
    label: 'Set 2 — SITRAK trucks (2 units, USD)',
    text: `COMMERCIAL INVOICE
SET 2

Seller (Set 2): Seller Set 2 [Jinan, Shandong, China]
INVOICE NO.: YE253201XS-6 DATE: January 21, 2026 Country of Origin: China
Terms of Delivery: FOB QINGDAO

Buyer: Buyer Set 2 [Warsaw, Poland]
Port of Loading: Qingdao, China Contract No.: YE253201XS
dated March 19, 2025 Specification No. 4 of the Contract signed on March 19, 2025

Item | Description and Specification | Qty | Unit Price (USD) FOB Qingdao | Total FOB Amount (USD)
1 | SITRAK C7H 4x2 TRACTOR Model: ZZ4186V391HE1B Engine Volume: 12419 ccm | Power: 353 kW Emission: EURO-5 | Trademark: SINOTRUK Year of Manufacture: 2026 Wheelbase: 3900mm | Color: WHITE VIN NO / ENGINE NO: LZZ7CCWD8SC746117 / 251217006587 | 1 UNIT | 46,900.00 | 46,900.00
2 | SITRAK C7H 6x4 GRAIN CHASSIS Model: ZZ3256V464ME Engine Volume: 10518 ccm | Power: 324 kW Emission: EURO-5 | Trademark: SINOTRUK Year of Manufacture: 2026 Load Capacity: 24700 kg | GVW: 35000 kg Wheelbase: 4625mm | Color: GREEN VIN NO / ENGINE NO: LZZ8DMVF5SC740964 / 251217210357 | 1 UNIT | 48,700.00 | 48,700.00

TOTAL | 2 UNITS | | USD 95,600.00

SELLER: Seller Set 2
BUYER: Buyer Set 2`,
  },
  {
    label: 'Set 3 — Excavator (1 unit, CNY)',
    text: `COMMERCIAL INVOICE
SET 3

Seller (Set 3): Seller Set 3 [Qingdao, Shandong, China]
DATE: 2026-02-03 INVOICE NO.: UKOWRU23002-Z-18
CONTRACT NO.: UKOWRU23002-Z dd 12.07.2023

To Messrs: Buyer Set 3 Ukraine, 08147, Kyiv Region
Kyivsvyatoshyn District, Village of Sofiivska Borshchahivka,
Hetmanska St., Building 6 Office 49
FROM: Qingdao, China TO: Ukraine Terms: FOB Qingdao, China

Marks & Nos. | Commodity & Description | Qty (Units) | Unit Price CNY FOB Qingdao | Amount CNY
N/M | Excavator FR335F (Cummins + Kawasaki) VIN NO.: FTC003RNHSH556178 ENGINE NUMBER: 93464809 | 1 | 715,000.00 | 715,000.00

TOTAL | 1 | CNY | 715,000.00

SAY: CNY SEVEN HUNDRED AND FIFTEEN THOUSAND.

SIGNED BY: Seller Set 3`,
  },
  {
    label: 'Set 4 — JCB wheel loaders (2 units, GBP)',
    text: `INVOICE
SET 4

Seller (Set 4): Seller Set 4 [Staffordshire, United Kingdom] VAT Reg No: GB125694554
INVOICE NO. and DATE: 98139446 / 29.01.2026 Sales Order No.: 40104042
Account No.: 5002632 Dealer Order No.: CML8771

To (Buyer Set 4): Buyer Set 4 54-A Petropavlovskaya Str. 04086
Kiev, Ukraine VAT Reg No: UA328283826567

Sailing Date: 06/02/2026 Vessel/Aircraft: CONTAINERSHIPS VIII
Port of Loading: NHAVA SHEVA Port of Discharge: GDYNIA
Final Destination: UKRAINE Currency: UK STERLING

Description | VIN | Engine No. | Container No. | Model | Price (GBP)
JCB 455 I WHEELED LOADER AS PER SALES CONTRACT NO.1 DD 29.03.2019 NO. OF PACKAGES: ONE PIECE TOTAL WEIGHT: 17,900.00 KGS Country of Origin: INDIA Delivery Terms: FOB EORI Commodity: 8429519900 | PUN455ZXKT3597405 | U3273924 | SEGU7625046 | 455 I | 91,511.00
JCB 455 I WHEELED LOADER AS PER SALES CONTRACT NO.1 DD 29.03.2019 NO. OF PACKAGES: ONE PIECE TOTAL WEIGHT: 17,900.00 KGS Country of Origin: INDIA Delivery Terms: FOB EORI Commodity: 8429519900 | PUN455ZXJT3597406 | U2713825 | CRXU7686375 | 455 I | 91,511.00

TOTAL | | | | | GBP 183,022.00

Payment Terms: INDIA 45 days from End of Month of Invoice
EXPORTER DECLARATION: Products are of United Kingdom preferential origin, Seller Set 4.

Seller Set 4`,
  },
  {
    label: 'Set 5 — Tyres (24 pcs, USD)',
    text: `COMMERCIAL INVOICE
SET 5

Seller (Set 5): Seller Set 5 [Tokyo, Japan]
Invoice No.: 5GA00164 Sales Note No.: VT358300 Invoice Date: 2026/01/29
Sec. Code: B401

Buyer: Buyer Set 5 Ukraine 50095, Dnepropetrovsk Region Kryvyi Rih,
1 Ordzhonikidze Street

Vessel: MAERSK NESNA From: Moji Port in Japan To: Gdansk, Poland
On or About: 2026/02/10 L/C No.: LCI-26/004
Payment Terms: L/C at 80 days from B/L date issuance Issued by: Bank Set 5 (Kiev)

IN ACCORDANCE WITH THE CONTRACT NO. 2123 DATED 06.12.2024 AND SPECIFICATION NO. 4 DATED 26.12.2025 THERETO

Marks & Numbers | Items | Quantity | Unit Price (USD) | Amount (USD) | Delivery Terms
N/M | TYRES 33 00/R51 (Manufacturer: Bridgestone) HS CODE: 4011.80 Sales Note No. VT358300 | 24 PCS | @ USD 16,958.0000 | USD 406,992.00 | CIP GDANSK, POLAND (INCOTERMS 2020)

TOTAL | 24 PCS | | USD 406,992.00

TOTAL NO. OF PACKAGES: 24 PCS
THE CARGO IS IN TRANSIT TO KRYVYI RIH, UKRAINE

SERIAL NO.: S6S002194, S6S002042, S6S002044, S6S001900, S6S001625, S6S002195, S6S002192, S6S002357, S6S002506,
S6S002193, S6S002043, S6S001764, S6S002508, S6S002663, S6S002041, S6S002355, S6S002662, S6S002507, S6S001898,
S6S002356, S6S002660, S6S002505, S6S002661, S6S002354.

Seller Set 5 - Assistant General Manager, Compliance Control Dept.`,
  },
]

// ── Packing Lists ────────────────────────────────────────────────────────

export const PACKING_LIST_SAMPLES: DocumentSample[] = [
  {
    label: 'Set 1 — FAW chassis (6 units)',
    text: `PACKING LIST
SET 1

Seller (Set 1): Seller Set 1 [China]
INVOICE NO.: 25FAWT1701E02-1/2/3 DATE: February 03, 2026
TRADE TERMS: FOB QINGDAO

Buyer: Buyer Set 1 46, Vintera Street, Office 2.24, 69015
Zaporizhzhya, Ukraine
TO: Gdansk, Poland Terms of payment: 100% prepayment before delivery

Container | VIN | Engine No. | Description | Qty | GW/NW (KG) | CBM
SEGU7614252 | LFNAHUMG6TAB98329 | 54244730 | FAW 4x2 Chassis CA5181P28K2L4E5A80 Wheelbase 4300mm | 1 | 5,600 | 61.31
SEGU7614252 | LFNAHUMG2TAB98330 | 54244721 | FAW 4x2 Chassis CA5181P28K2L4E5A80 Wheelbase 4300mm | 1 | 5,600 | 61.31
SEGU7675155 | LFNAHUMG4TAB98331 | 54244728 | FAW 4x2 Chassis CA5181P28K2L4E5A80 Wheelbase 4300mm | 1 | 5,600 | 61.31
SEGU7675155 | LFNAHUMG6TAB98332 | 54244726 | FAW 4x2 Chassis CA5181P28K2L4E5A80 Wheelbase 4300mm | 1 | 5,600 | 61.31
TEXU8950713 | LFNAHUMG8TAB98333 | 54244733 | FAW 4x2 Chassis CA5181P28K2L4E5A80 Wheelbase 4300mm | 1 | 5,600 | 61.31
TEXU8950713 | LFNAHUMGXTAB98334 | 54244727 | FAW 4x2 Chassis CA5181P28K2L4E5A80 Wheelbase 4300mm | 1 | 5,600 | 61.31

TOTAL | 6 | 33,600 | 367.86

SAY: SIX (6) UNITS ONLY

Signed by: Seller Set 1`,
  },
  {
    label: 'Set 2 — SITRAK trucks (2 units)',
    text: `DETAILED PACKING LIST
SET 2

Seller (Set 2): Seller Set 2 [Jinan, Shandong, China]
DATE: January 21, 2026 INVOICE NO.: YE253201XS-6 NO. OF PACKAGES: 2

SHIPPING MARKS: N/M

Item No. | Description | Quantity | Net Weight (KG) | Gross Weight (KG)
1 | SITRAK C7H 4x2 TRACTOR Model: ZZ4186V391HE1B VIN NO.: LZZ7CCWD8SC746117 | 1 UNIT | 7,500.00 | 7,500.00
2 | SITRAK C7H 6x4 GRAIN CHASSIS Model: ZZ3256V464ME VIN NO.: LZZ8DMVF5SC740964 | 1 UNIT | 10,300.00 | 10,300.00

TOTAL: | 2 UNITS | 17,800.00 | 17,800.00

Authorized Signature: Seller Set 2`,
  },
  {
    label: 'Set 4 — JCB wheel loaders (2 units)',
    text: `PACKING LIST
SET 4

Seller (Set 4): Seller Set 4 [Staffordshire, United Kingdom]
Invoice No. and Date: 139446 / 29.01.2026 Sales Order No.: 40104042 Account No.: 5002632

To (Buyer Set 4): Buyer Set 4 04086 Kiev, Ukraine

Sailing Date: 06/02/2026 Vessel: CONTAINERSHIPS VIII
Port of Loading: NHAVA SHEVA Port of Discharge: GDYNIA
Final Destination: UKRAINE

Description | VIN | Engine No. | Container No. | Packages | Total Weight (KGS) | Price (GBP)
JCB 455 I WHEELED LOADER AS PER SALES CONTRACT NO.1 DD 29.03.2019 Country of Origin: INDIA | PUN455ZXKT3597405 | U3273924 | SEGU7625046 | ONE PIECE | 17,900.00 | 91,511.00
JCB 455 I WHEELED LOADER AS PER SALES CONTRACT NO.1 DD 29.03.2019 Country of Origin: INDIA | PUN455ZXJT3597406 | U2713825 | CRXU7686375 | ONE PIECE | 17,900.00 | 91,511.00

TOTAL | | | | 2 PIECES | 35,800.00 | GBP 183,022.00

Seller Set 4`,
  },
  {
    label: 'Set 5 — Tyres (24 sets)',
    text: `PACKING LIST
SET 5

Seller (Set 5): Seller Set 5 [Tokyo, Japan]
Invoice No.: 5GA00164 Sales Note No.: VT358300 Invoice Date: 2026/01/29

Buyer: Buyer Set 5 Ukraine 50095, Dnepropetrovsk Region Kryvyi Rih,
1 Ordzhonikidze Street

Vessel: MAERSK NESNA From: Moji Port in Japan To: Gdansk, Poland
On or About: 2026/02/10 Date of Packing List: JAN. 29, 2026

IN ACCORDANCE WITH THE CONTRACT NO. 2123 DATED 06.12.2024 AND SPECIFICATION NO. 4 DATED 26.12.2025 THERETO

Container No. | Seal No. | Description | Qty | Net Weight (KGS) | Gross Weight (KGS) | Measurement (CBM)
MAEU4049979 | ML-JP0371580 | TYRES 33 00/R51 Serial: S6S002194, S6S002042, S6S002044, S6S001900, S6S001625, S6S002195, S6S002192, S6S002357 | 8 SETS | 18,722 | 18,722 | 63.720
MAEU4134448 | ML-JP0367223 | TYRES 33 00/R51 Serial: S6S002506, S6S002193, S6S002043, S6S001764, S6S002508, S6S002663, S6S002041, S6S002355 | 8 SETS | 18,722 | 18,722 | 63.720
MAEU4106507 | ML-JP0367204 | TYRES 33 00/R51 Serial: S6S002662, S6S002507, S6S001898, S6S002356, S6S002660, S6S002505, S6S002661, S6S002354 | 8 SETS | 18,723 | 18,723 | 63.720

TOTAL | | | 24 SETS | 56,167 | 56,167 | 191.160

TOTAL: NO. OF PACKAGES: 24 SETS | NET WEIGHT: 56,167 KGS | GROSS WEIGHT: 56,167 KGS | MEASUREMENT: 191.160 M3

Seller Set 5 - Assistant General Manager, Compliance Control Dept.`,
  },
]

// ── Random / unrelated text ──────────────────────────────────────────────

export const SAMPLE_RANDOM_TEXT = `The European Central Bank (ECB) announced today that it will maintain
its key interest rates unchanged at the current level. The decision was
widely expected by market analysts. In other news, the latest employment
data from the Bureau of Labor Statistics showed a moderate increase in
non-farm payrolls, with the unemployment rate holding steady at 3.7%.
Weather forecasts indicate a mild winter ahead for most of Western Europe.`
