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
  {
    label: 'Set 7 — Coffee cups (123 cartons)',
    text: `BILL OF LADING
SET 7
Non-Negotiable COPY — Ocean or Combined Transport Bill of Lading

Shipper / Exporter: Ningbo Huaxin Trade Co., Ltd.
Room 501, Building 9, Haishu Tech Park, No.55 Zhongshan Rd., Haishu District, Ningbo, China
TEL: +86-574-87112200 FAX: +86-574-87112201

Consignee: Vesta Trading Ltd.
Saksahanskoho Str., 42/7, Kyiv, Ukraine, 01033
Andrii Kovalenko, +380671234567

Notify Party: Same as Consignee

Forwarding Agent: Nordic Freight Services China Limited Ningbo Branch
For Delivery of Goods Apply to: Nordic Freight Services Poland Sp. z o.o.
Swietojanska 12, Tower B, 5th Floor, 81-368 Gdynia, Poland

Document Number: S26SNG20033441
B/L No.: 26NG20033441

Vessel / Voyage: COSCO FORTUNE / 718E
Place of Receipt: Ningbo, China
Port of Loading: Ningbo Pt, China
Port of Discharge: Gdansk, Poland
Final Destination: Gdansk, Poland

Container / Seal | No. of Packages | Description of Goods | Gross Weight | Measurement
MSKU7234567 / CN5599221 | 123 CARTON(S) | COFFEE CUP | 1791 KG | 9.69 M3
1 x 40HC | | |
Mode: CFS/CFS | | |

SHIPPED ON BOARD 24-Jan-26
FREIGHT COLLECT

Carrier's Receipt: ONE HUNDRED AND TWENTY THREE CARTON(S)
Freight Charges Payable at: Gdansk, Poland
No. of Original B/L: 3 (THREE)
Place and Date of Issue: Ningbo, 12-Mar-26

Signed for the Carrier Nordic Freight Services International A/S
by Nordic Freight Services China Limited Ningbo Branch as Agent of the Carrier`,
  },
  {
    label: 'Set 8 — Auto brake parts (7 pallets)',
    text: `MTD BILL OF LADING
SET 8
MTD No.: BLR/GDY/09123
Express BL

Consignor: Geodis India Pvt. Ltd.
Prestige Towers, No.118, 6th Floor, 3rd Main, Opp. HDFC Bank, 2nd Stage,
Indiranagar, Near Apollo Pharmacy
Bangalore, Karnataka, India 560071
TEL: +91-80-41567800 FAX: +91-80-41567824

Consignee (or order): To the Holder of Geodis India Pvt. Ltd. Seaway BL: BLR/GDY/09123A

Notify Party: Continental Brake Systems Poland Sp. z o.o.
Logipark Sp. z o.o. ul. Traugutta 12, 51-163 Wroclaw, Poland
EMAIL: marek.nowak@contbrake.com

Carrier: Universal Freight Ltd
Horizon Tower, 8th Floor, LBS Marg, Vikhroli, Mumbai - 400 079
CIN No.: L63020MH2006PLC084612
FMC Reg. No. 034921 | MTD/DGS/5192/AUG/2029

Delivery Agent: Scan Global Logistics Polska Sp. z o.o.
Budynek Baltic Plaza, Waszyngtona 15-17, 81-342 Gdynia

Place of Acceptance: Bangalore
Port of Loading: Nhava Sheva
Port of Discharge: Gdynia
Vessel & Voyage No.: ONE INNOVATION (012E)
Place of Delivery: Gdynia

Container No.(s) | Marks and numbers | Packages / Description | Gross Weight | Measurement
MSKU 912478-5 | : 40 HC | 7 PALLETS AS PER ATTACHED SHEET. | 3605.000 KG | 7.492 CBM
Seal: IN2983979 |
Cust. Seal: 6550569

Shipping Bill Details: 7781616 : 04/11/2025

ATTACHED LIST TO BL NO. BLR/GDY/09123:
Marks: 1-7 | APEX FORGING INDIA LIMITED | APX PART# FG00812
7 PALLETS | HS/NCM: 87083000
FORGED & MACHINED PARTS FOR AUTOMOBILE
AUTOMOTIVE COMPONENTS — ADJUSTING NUT, FOUNDATION BRAKE
PART # 7514334165
INV NO: EX1357000464 DT: 31-10-2025
SB NO: 7781616 DT: 04-11-2025
HS CODE: 87083000
NET WEIGHT: 3157.000 KGS
Total: 7 pallets | 3605.000 KG | 7.492 CBM

FREIGHT PREPAID
FREIGHT AS ARRANGED
DAP SHIPMENT / DOOR DELIVERY
ALL DESTINATION CHARGES ARE PREPAID
LCL/LCL CFS/DOOR
CUSTOM CLRS ON CNEE A/C
EXPRESS RELEASE

Number of original BL/MTD(s): 0
Place and date of issue: Bangalore, 17-November-2025

Signed for Universal Freight Ltd as Agent for the Carrier`,
  },
  {
    label: 'Set 9 — Rubber parts (1 pallet)',
    text: `MTD BILL OF LADING
SET 9
MTD No.: TKL/GDY/08321
Express BL

Consignor: Flexon Rubber India Limited
Plot No. 14-A, Sector - 8, Ecotech - 3, Greater Noida,
Uttar Pradesh-201306

Consignee (or order): B. Mueller Hydraulic Systems Swidnica Sp. z o.o.
Ul. Metalowa 7, PL-58-100 Swidnica, Poland
Kind Attn. Mr. Tomasz Jankowski - Wierzbicka

Notify Party: Same as Consignee

Carrier: Universal Freight Ltd
Horizon Tower, 8th Floor, LBS Marg, Vikhroli, Mumbai - 400 079
CIN No.: L63020MH2006PLC084612
FMC Reg. No. 034921 | MTD/DGS/5192/AUG/2029

Delivery Agent: Scan Global Logistics Polska Sp. z o.o.
Waszyngtona 15-17, 81-342 Gdynia, Poland

Place of Acceptance: Tughlakabad
Port of Loading: Mundra
Port of Discharge: Gdynia
Vessel & Voyage No.: OOCL BERLIN (1QGH2X2NB)
Place of Delivery: 58-100 Swidnica via Gdynia

Container No.(s) | Marks and numbers | Packages / Description | Gross Weight | Measurement
TRHU 567123-4 | : 40 HC | 1 PALLET AS PER ATTACHED SHEET. | 271.000 KG | 0.983 CBM
Seal: M 1709032 |
C.Seal: 739180

Shipping Bill Details: 8714639 : 05/12/2025

ATTACHED LIST TO BL NO. TKL/GDY/08321:
Marks: 01-01 PALLET | LCL/LCL CFS/DOOR
SAID TO CONTAIN:
01 PALLET ONLY CONTAINING
AUTOMOBILE RUBBER PARTS
GROMMET OAU 525
809 ARTICLE NO.3.001.622-00 (0211171A)
INVOICE NO. 37311922 DT. 26.11.2025
HS CODE: 40169990
IEC NO. 5215000062
NET. WT.: 240.000 KGS
Total: 1 pallet | 271.000 KG | 0.983 CBM

FREIGHT PREPAID
INLAND HAULAGE PREPAID
DOOR DELIVERY PREPAID
DESTINATION CHARGES PREPAID
TRUCKING CHARGES: PREPAID
DESTINATION CUSTOM CLEARANCE: PREPAID
DUTY AND TAXES ON CONSIGNEE A/C
Shipped on Board: 19/12/2025
EXPRESS RELEASE

Number of original BL/MTD(s): 0
Place and date of issue: New Delhi, 19-December-2025

Signed for Universal Freight Ltd as Agent for the Carrier`,
  },
]

/**
 * Waybills — structurally similar to a B/L but titled
 * "WAYBILL - NON NEGOTIABLE". The classifier may return bill_of_lading
 * (functionally equivalent for customs) or unknown.
 */
export const WAYBILL_SAMPLES: DocumentSample[] = [
  {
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
  },
  {
    label: 'Set 6 — Pumps & sprayers (846 cartons, waybill)',
    text: `DRAFT WAYBILL — NON NEGOTIABLE
SET 6
Waybill Number: NGP9988776A | Voyage: 1FL2AW1MA

Carrier: CMA CGM S.A.
CMA CGM Société Anonyme au Capital de 234 988 330 Euros
Head Office: 4, quai d'Arenc - 13002 Marseille - France

Shipper: Pacific Bridge Trading Co., Ltd
Room 8A, Building 12, Futian Commerce Center, Futian District, Shenzhen, China
+86-755-83456789 | VAT NO: 91440300MA7XYZ1234

Consignee: Black Sea Logistics Ltd
Deribasivska Str., 25, Of. 3, 65014, Ukraine, Odesa
CODE 41234567

Notify Party: Same as Consignee

Place of Receipt: Ningbo
Port of Loading: Ningbo, China
Vessel: CMA CGM Georg Forster
Port of Discharge: Gdansk, Poland
Freight to be Paid at: Ningbo

Container / Seal | No. and Kind of Packages | Description | Gross Weight Cargo (KGS) | Tare (KGS) | Measurement (CBM)
TCLU8812345 / K9912345 | 1 x 40HC | 846 CARTONS | 9829.300 | 3850 | 62.431
N/M | | FOAM PUMP |
| | LOTION PUMP |
| | FOAM TRIGGER SPRAYER |
| | TRIGGER SPRAYER |
| | FINE MIST SPRAYER |
| | MOLD SPARE PART |
| | HBL NO.: PBTRD26020112A |
| | HBL NO.: PBTRD26020112B |
| | GOODS IN TRANSIT TO UKRAINE |

Total: 1 CONTAINER(S) | 846 CARTONS
SAY EIGHT HUNDRED FORTY-SIX CARTONS

Number of Original Waybills: ZERO (0)
Place and Date of Issue: Ningbo, 14 JAN 2026

SIGNED FOR THE CARRIER CMA CGM S.A.
BY CMA CGM LIUZHOU as agents for the carrier CMA CGM S.A.`,
  },
]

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
  {
    label: 'Set 6 — Mold spare part (1 set, EUR)',
    text: `COMMERCIAL INVOICE
SET 6

Seller: Dongfang Precision Mould Co., Ltd.
15 Changjiang Road, Jiaojiang, Taizhou, Zhejiang, China

INVOICE NO: DF260201A DATE: 5 JAN, 2026

To: Limited Liability Company «Greenpack» (Greenpack)
45 Shevchenko Str., Bldg 3, Irpin, Kyiv Region, Ukraine

Port of Loading: Ningbo, China Port of Discharge: (not specified)

Marks | Description of Goods | Quantity | Unit Price | Amount
YC | HS CODE: 8480719090 | | FOB |
   | MOLD SPARE PART | 1 SET | EUR 3,347.00 | EUR 3,347.00
   | TOTAL | 1 SET | | EUR 3,347.00

SAY TOTAL EUROS THREE THOUSAND, THREE HUNDRED AND FORTY-SEVEN ONLY.
THE COUNTRY OF ORIGIN IS CHINA

Taizhou City Yichuan Mould Co., Ltd.`,
  },
  {
    label: 'Set 7 — Thermal mugs & thermos (6000 pcs, USD)',
    text: `INVOICE
SET 7

Seller: Ningbo Huaxin Trade Co., Ltd.
Room 501, Building 9, Haishu Tech Park, No.55 Zhongshan Rd., Haishu District, Ningbo, China
TEL: 86-0574-87112200 FAX: 86-0574-87112201

INV.NO: HX26-22VT S/C NO: HX25301-VT3
INV.DATE: 7-Jan-26

Sold To: Vesta Trading Ltd
Ukraine, 01033, Kyiv, Saksahanskoho Street 42/7

P.O.E.: Ningbo, China P.O.D.: Gdansk, Poland

Marks&Nos. | Description | Quantity | Units Price | Amount(USD)
           |             |          | FOB NINGBO, CHINA |
VESTA TRADING LLC. | Thermal Mug Dubai with LED Display 510 ml | 3,000 PCS | 2.20 | 6,600.00
MODEL: TEMP | Thermos Temp 2 450 ml | 3,000 PCS | 1.45 | 4,350.00
MADE IN CHINA |

TOTAL: 6,000 PCS | | 10,950.00

SAY TOTAL IN US.DOLLARS TEN THOUSAND NINE HUNDRED AND FIFTY ONLY.

Ningbo G-Teng Trade Co., Ltd`,
  },
  {
    label: 'Set 8 — Auto brake parts (8064 nos, EUR)',
    text: `CUSTOMS INVOICE
SET 8

IEC: 0399060278 | GSTIN: 29AABCM6632J1Z8

Exporter: CIE Automotive India Limited
(Bill Forge Division) Plant - 2
98/L, KIADB Indl. Area, Phase-II, Jigani,
Bangalore - 560 105, Karnataka, India
TEL: 91 80 29606041 FAX: 91 80 29606051

Invoice No. & Date: EX1246000353 DATED 31-10-2025
Buyer's Order No. & Date: 5500272445 Dt 01.01.2020

Registered Office: CIE Automotive India Limited
Suite F9D, Grand Hyatt Plaza (Lobby Level),
Off Western Express Highway, Santacruz (E) Mumbai - 400 055

Consignee: ZF CV Systems Poland Sp. z o.o.
@SprintBOX sp.z o.o.
EXT Warehouse for WABCO PL, Kwiatkowkiego 5, 52-407 Wroclaw, Poland
Kind Attn: Beata Hetnarowicz
Tel No.: +48 71 749 50 23 | e_mail id: beata.hetnarowicz@zf.com

Buyer (if other than consignee): ZF CV Systems Poland Sp. z o.o.
ul. Ostrowskiego 34, 53-238 Wroclaw, Poland
BDO: 000014670 | VAT-No.: PL7291004815

Pre-carriage by: BY ROAD | Place of Receipt: ICD BANGALORE
Port of Loading: Nhava Sheva Port
Port of Discharge: Warsaw, Poland | Final Destination: Wroclaw, Poland
Country of Origin: INDIA | Country of Final Destination: POLAND
Terms of Delivery & Payment: DAP

REX #: INREX0399060278EC001

Marks & Nos / Container no | Description of Goods | Net Weight | Quantity (NOS) | Rate (EUR) | Amount (EUR)
1 to 07 | SEVEN PALLETS | Parts & Accessories of the Motor Vehicles | 3157 Kgs | 8064 Nos | 4.48640 | 36,178.33
| | Machined parts/components made wholly or predominantly |
| | of alloy steel, forged or manufactured through forging process |
| | (DB SI No.: 870830) - DB002 & 003 |
| | (CTH No.: 87083000) - GNX200 |
| | FORGED & MACHINED PARTS FOR AUTOMOBILE |
| | AUTOMOTIVE COMPONENTS |
| | Adjusting Nut, Foundation Brake |
| | Part # 6403223054 |
| | CIE Part # WB00635 |

NET WEIGHT: 3157.00 KG
GRS WEIGHT: 3605.00 KG
Total amount in EURO: 36,178.33

Amount Chargeable: EURO Thirty Six Thousand One Hundred Seventy Eight and cents Thirty Three Only.

For CIE Automotive India Limited
Nagendra Murthy .C .N — Manager-Production Control & Logistics
BANGALORE/ 31.10.2025`,
  },
  {
    label: 'Set 9 — Rubber parts (120000 pcs, EUR)',
    text: `COMMERCIAL INVOICE
SET 9

Manufacturer & Exporter: Woco Tech Elastomere Noida Limited
Plot No.27-I, 27-J, Sector-31,
Ecotech - I, Greater Noida - 201310 (UP), India
CIN NO.U34300DL2004PLC125216
Tel. Phone Nos. 91-120-4505400, 2547721 | Fax No. 91-120-2545662

Invoice No. & Date: 26200811 DT.26.11.2025
Exporter Code No.: 4104000051
Buyer's Order No. & Date: 5500018537/00010 Dt.04.01.2018
GSTIN: 09AAACW5183B1ZE
Delivery No.16262

Consignee: A. Kayser Automotive Systems Klodzko, Sp. z o.o.
Ul. Przemyslowa 3, PL-57-312 Jaszkowa Dolna, Poland
Kind Attn. Mr. Klaudia Michalak-Wierzbicka
Tel./Phone: +48746335782

Buyer (if other than Consignee): Same

Country of Origin: INDIA | Country of Final Destination: Poland
Terms of Delivery and Payment: Delivery - DAP
Payment - D/A 60 Days
ICICI Bank Limited, K-1, Senior Mall, Sector-18, Noida - 201301 (U.P.)
Current A/c No.0031060011310 | AD CODE - 6390034 | Swift Code-ICICINBBCTS

Pre-carriage by: By Road | Place of Receipt by Pre-Carrier: ICD, TKD / DADRI
Port of Loading: Nhavasheva, Mumbai
Port of Discharge: Hamburg | Final Destination / Place of Delivery: Gdynia

No. & Kind of Packages: 24/01/01 to 24/01/24

Sr. No. | Article No. | Description of Goods | Quantity (Nos.) | Rate (per 100 pcs.) | Amount (Euro)
1 | 3.001.622-00 (0211171A) | Automobile Rubber Parts — Grommet OAU 525 809 | 120000 | 6.50 | 7800.00

No. of BOXES: 24
Total Euro: 7800.00
G.Total Euro: 7800.00

Amount Chargeable (in Words): EURO SEVEN THOUSAND EIGHT HUNDRED ONLY

EXPORT UNDER 100% EOU SCHEME
EOU Shipment No. WTENL- 811 (LCL)

STATEMENT ON ORIGIN:
The Exporter INREX4104000051N7038 of the products covered by this document declares that,
except where otherwise clearly indicated, these products are of India Preferential Origin.

For Woco Tech Elastomere Noida Ltd.
Authorised Signatory`,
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
  {
    label: 'Set 6 — Mold spare part (1 set)',
    text: `PACKING LIST
SET 6

Seller: Dongfang Precision Mould Co., Ltd.
15 Changjiang Road, Jiaojiang, Taizhou, Zhejiang, China

INVOICE NO: DF260201A DATE: 05 JAN, 2026

To: Limited Liability Company «Greenpack» (Greenpack)
45 Shevchenko Str., Bldg 3, Irpin, Kyiv Region, Ukraine

DESCRIPTION OF GOODS | QUANTITY | Packaging(CASE) | G.W.(KGS) | N.W.(KGS) | MEAS(CBM)
MOLD SPARE PART | 1 SET | 1 CASE | 13.8KGS | 13.8KGS | 0.021CBM
HS CODE: 8480719090 |

TOTAL | 1 SET | 1 CASE | 13.8KGS | 13.8KGS | 0.021CBM

MARKS: YC
THE COUNTRY OF ORIGIN IS CHINA

Taizhou City Yichuan Mould Co., Ltd.`,
  },
  {
    label: 'Set 6 — Pumps & sprayers (845 cartons)',
    text: `PACKING LIST
SET 6

Seller: Yuyao Hengda Plastic Industry Co., Ltd
No.88 Mingshan Road, Lizhou Town, Yuyao City, Zhejiang Province, P.R. China

INV NO: HD2025Y221 INV DATE: 26/1/8
CONTRACT NO: 020824 CONTRACT DATE: 01.07.2024

To: Limited Liability Company «Greenpack» (Greenpack LLC)
45 Shevchenko Str., Bldg 3, Irpin, Kyiv Region, Ukraine
tel.: +38(04597)5-22-18

Country of origin: China Terms of delivery: FOB Ningbo

MARK | DESCRIPTION | PKG (CTN) | QTY (PCS) | G.W. (KGS) | N.W. (KGS) | MEAS (M3)
GREENPACK LLC | NB106-F Foam pump with transparent cover Size: 42/410 Color: white Tube length: 125MM after gasket | 250 | 100000 | 2925 | 2675 | 17.40
| NB201 Trigger sprayer, Sprayer/steam Size: 28/410 Color: all white Tube length: 265MM after gasket | 140 | 70000 | 1505 | 1365 | 11.06
| NB104-E Lotion pump Screw lock lotion pump, smooth Dosage: 4cc Size: 28/410 Color: black Tube length: 210MM after gasket | 240 | 120000 | 2748 | 2484 | 16.05
| NB304 Fine mist sprayer, ribbed Size: 24/410 Color: black head and closure, natural cap Tube length: 180MM after gasket | 75 | 150000 | 1132.5 | 1050 | 6.84
| NB201 Foam Trigger sprayer metal mess Size: 28/410 Color: head in red, others all white Tube length: 265MM after gasket | 140 | 70000 | 1505 | 1365 | 11.06

TOTAL | 845 | 510000 pcs | 9815.50 | 8939.00 | 62.41

SAY TOTAL: SAY EIGHT HUNDRED FORTY FIVE CARTONS ONLY`,
  },
  {
    label: 'Set 7 — Thermal mugs & thermos (123 cartons)',
    text: `PACKLIST
SET 7

Seller: Ningbo Huaxin Trade Co., Ltd.
Room 501, Building 9, Haishu Tech Park, No.55 Zhongshan Rd., Haishu District, Ningbo, China
TEL: 86-0574-87112200 FAX: 86-0574-87112201

DATE: 7-Jan-26
INV. NO: HX26-22VT

To: Vesta Trading LLC.

Marks&Nos. | Description | Quantity | Package | G.W/N./W(kg) | Vol.(m3)
VESTA TRADING LLC. | Thermal Mug Dubai with LED Display 510 ml | 3,000 PCS | 60 CTNS | 900.00 / 840.00 | 5.330
MODEL: TEMP | Thermos Temp 2 450 ml | 3,000 PCS | 63 CTNS | 891.00 / 831.00 | 4.360
MADE IN CHINA |

TOTAL: | | 123 CTNS | 1791.00 / 1671.00 | 9.69

SAY TOTAL PACKED IN ONE HUNDRED AND TWENTY-THREE CARTONS ONLY.

Ningbo G-Teng Trade Co., Ltd`,
  },
  {
    label: 'Set 8 — Auto brake parts (7 pallets)',
    text: `CUSTOMS PACKING LIST
SET 8

IEC: 0399060278 | GSTIN: 29AABCM6632J1Z8

Exporter: CIE Automotive India Limited
(Bill Forge Division) Plant - 2
98/L, KIADB Indl. Area, Phase-II, Jigani,
Bangalore - 560 105, Karnataka, India

Invoice No. & Date: EX1246000353 DATED 31-10-2025
Buyer's Order No. & Date: 5500272445 Dt 01.01.2020

Consignee: ZF CV Systems Poland Sp. z o.o.
@SprintBOX sp.z o.o.
EXT Warehouse for WABCO PL, Kwiatkowkiego 5, 52-407 Wroclaw, Poland

Buyer: ZF CV Systems Poland Sp. z o.o.
ul. Ostrowskiego 34, 53-238 Wroclaw, Poland

Pre-carriage by: BY ROAD | Place of Receipt: ICD BANGALORE
Port of Loading: Nhava Sheva Port
Port of Discharge: Warsaw, Poland
Country of Origin: INDIA | Country of Final Destination: POLAND
Terms of Delivery & Payment: DAP

Marks & Nos / Container no | Description of Goods | Quantity (NOS) | Remarks
1 to 07 | SEVEN PALLETS |
| FORGED & MACHINED PARTS FOR AUTOMOBILE |
| AUTOMOTIVE COMPONENTS |
| Adjusting Nut, Foundation Brake |
| Part # 6403223054 |
| CIE Part # WB00635 |
| (DB SI No.: 870830) - DB002 & 003 |
| (CTH No.: 87083000) - GNX200 |
| | PALLET #: 1 | 1152
| | PALLET #: 2 | 1152
| | PALLET #: 3 | 1152
| | PALLET #: 4 | 1152
| | PALLET #: 5 | 1152
| | PALLET #: 6 | 1152
| | PALLET #: 7 | 1152
| | TOTAL | 8064

NET WEIGHT: 3157.00 KG
GRS WEIGHT: 3605.00 KG
DIMENSION: 1270 X 870 X 950 (LxBxH) (in mm) * Seven Pallets

CIE Automotive India Limited
Nagendra Murthy .C .N — Manager-Production Control & Logistics`,
  },
  {
    label: 'Set 9 — Rubber parts (1 pallet, 24 boxes)',
    text: `PACKING LIST
SET 9

Manufacturer & Exporter: Woco Tech Elastomere Noida Limited
Plot No.27-I, 27-J, Sector-31,
Ecotech - I, Greater Noida - 201310 (UP), India

Invoice No. & Date: 26200811 DT.26.11.2025
Exporter Code No.: 4104000051
Buyer's Order No. & Date: 5500018537/00010 Dt.04.01.2018
Delivery No.16262

Consignee: A. Kayser Automotive Systems Klodzko, Sp. z o.o.
Ul. Przemyslowa 3, PL-57-312 Jaszkowa Dolna, Poland
Kind Attn. Mr. Klaudia Michalak-Wierzbicka
Tel./Phone: +48746335782

Country of Origin: INDIA
Terms of Delivery and Payment: Delivery - DAP, Payment - D/A 60 Days

Pre-carriage by: By Road | Place of Receipt: ICD, TKD / DADRI
Port of Loading: Nhavasheva, Mumbai
Port of Discharge: Hamburg | Place of Delivery: Gdynia

No. & Kind of Packages: 24/01/01 to 24/01/24

Sr. No. | No. of Box | Mode of Packing | Article No. | Description | Qty (Nos.) | Nos. / Box | Net Wt. (Kgs)
1 | 24 | Palletised Corrugated Box | 3.001.622-00 (0211171A) | Automobile Rubber Parts — Grommet OAU 525 809 | 120000 | 5000 | 240.00

N.Wt(Kgs): 240.00
G.Wt.(Kgs): 271.00
T.No.Boxes: 24

TOTAL: 120000
Grand Total: 120000

Dimension of Wooden Pallet: 1
1145 x 800 x 1080 mm. 01 Pallet (24 No. Boxes)

T G.Wt.(Kgs): 271.00
T.N.Wt(Kgs): 240.00

EXPORT UNDER 100% EOU SCHEME
EOU Shipment No. WTENL- 811 (LCL)

For Woco Tech Elastomere Noida Ltd.
Authorised Signatory`,
  },
]

// ── Random / unrelated text ──────────────────────────────────────────────

export const SAMPLE_RANDOM_TEXT = `The European Central Bank (ECB) announced today that it will maintain
its key interest rates unchanged at the current level. The decision was
widely expected by market analysts. In other news, the latest employment
data from the Bureau of Labor Statistics showed a moderate increase in
non-farm payrolls, with the unemployment rate holding steady at 3.7%.
Weather forecasts indicate a mild winter ahead for most of Western Europe.`

/**
 * AIS (Automated Import System) declaration — a Polish customs form,
 * NOT a shipping document. Should classify as "unknown".
 */
export const AIS_DECLARATION_SAMPLE: DocumentSample = {
  label: 'Set 7 — AIS declaration (Polish customs form)',
  text: `DEKLARACJA SKRÓCONA AIS PLUS
SET 7

LRN: 26LRNX8AB002199KT MRN: 26PL32201D0022X1R7
Kod oddziału: —
Data MRN: 2026-03-24 19:59
Masa całkowita brutto: 1791
Przewidywana data i godzina przybycia: 2026-03-24 00:00
Kod szczególnych okoliczności: F50
UC Zgłoszenia: PL322010 UC Kontrolny: PL322010
Agencja: NFRT AC

1. Przesyłka
Numer UCR: 26NG20033441 Masa brutto: 1791

1.1. Towar 1
Opis towaru: kubki termiczne
Termin czasowego składowania: 2026-06-22
Kod CN: 96170000

1.1.1. Opakowania
Rodzaj opakowań: PA Ilość opakowań: 123
Oznaczenia przesyłek: 26NG20033441

1.3. Odbiorca
Nazwa: Vesta Trading Ltd
Ulica i nr domu: 42/7, Saksahanskoho Street
Kod pocztowy: 01033 Miejscowość: Kyiv, Ukraine Kraj: UA

1.5. Szczegóły transportu
Numer kontenera: MSKU7234567 Status wypełnienia kontenera: B

2. Zgłaszający
Nazwa: Nordic Freight Services Poland Sp. z o.o.
Ulica i nr domu: Morska 45
Kod pocztowy: 80-557 Miejscowość: Gdańsk Kraj: PL
EORI: PL539000812300000

5. Miejsce wyładunku
Lokalizacja: Gdańsk UNLOCODE: PLGDN Kraj: PL

7. Środek transportu przy przybyciu
Numer identyfikacyjny: MSKU7234567 Rodzaj identyfikacji: 30`,
}
