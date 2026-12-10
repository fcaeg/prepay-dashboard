/* ---------- โปรเดือนนี้: โปรโมชั่นซิม Prepay + ประกาศสำคัญ ----------
   อัปเดตทุกเดือน: แก้เฉพาะ PROMO ด้านล่าง (เดือน, ประกาศ, โปรเด่น, การ์ดแคมเปญ และ Matcode ของแต่ละรายการ)
   ยอดขายเดือนนี้และสต็อกในแต่ละรายการคำนวณจากข้อมูลจริงตามตัวกรอง Region / ภาค / ประเภทสาขา / สาขา */
window.PROMO = {
  month: '2026-12',
  title: 'ธันวาคมนี้ โปรดี PREPAY',
  sub: 'แคมเปญ / ซิมแนะนำ สำหรับการขาย Prepaid · DEC’26',
  // Festive Campaign (HQ, Dec 2026): ซิมรายปี 2,750 ได้เน็ต 127GB/รอบ; ซิมรายปีหมด -> ซิม Mass 49 + แพ็กรายปีราคาเดียวกัน
  festive: {
    tag: 'FESTIVE CAMPAIGN', head: 'ซิมทรูรายปี รับเน็ตเพิ่มเดือนละ 27GB', channel: 'Branded Retail / Official Store',
    period: '4 ธ.ค. 2569 – 15 ม.ค. 2570', from: '2026-12-04', to: '2027-01-15', img: 'festive',
    deal: 'เน็ตรวม 127GB/รอบ (จากเดิม 100GB + เพิ่ม 27GB) · 15Mbps · 12 รอบ (รอบละ 30 วัน) · ราคาเดิม 2,750 บาท',
    perks: 'เน็ต 15Mbps 127GB/รอบ (FUP 128 Kbps) · โทรในเครือข่ายไม่อั้น* · โทรต่างเครือข่าย 60 นาที/รอบ · WiFi',
    yearly: { true: ['3000122199', '3000122191', '3000122169'], dtac: ['3000143085'] },
    mass: { true: ['3000090449', '3000104161', '3000090450', '3000104162', '3000098016', '3000104164'], dtac: ['3000142906'] },
    guides: [
      { img: 'true', title: 'ซิมรายปีหมด · ทรู', steps: ['เลือกซิม Mass ที่มีในช้อป: ฮัลโหล / โซเชียล / ทรูไอดี (49 บาท)', 'ขายแพ็กผ่าน Campaign Code JN785 · LVD 15Mbps 127GB/30D 12 Rounds = แพ็ก 2,701 + ซิม 49 = 2,750 บาท', 'ลูกค้าได้รับแพ็กวันถัดไป พร้อม SMS ยืนยัน'] },
      { img: 'dtac', title: 'ซิมรายปีหมด · ดีแทค', steps: ['ใช้ซิม Happy Net 49 บาท ที่มีในช้อป', 'ยกเลิก Additional แพ็กของซิม 49 บาท บน OMX: 21233677 MOT_Net5GB', 'เติมเงิน แล้วเลือกแพ็ก 21234586 · 15Mbps 100GB 30D 12 Rounds = 2,701 + 49 = 2,750 บาท (ได้แพ็กทันทีหลังสมัคร พร้อม SMS)'] },
    ],
  },
  notice: {
    tag: 'IMPORTANT NOTICE',
    head: 'ห้ามช้อปดำเนินการ Return SIM',
    lead: 'หากไม่ได้รับการเรียกคืน / คำสั่งจากส่วนกลาง',
    box: ['ห้ามส่ง SIM กลับคลังเองทุกกรณี', 'ต้องมีรายการ Recall หรือการยืนยันจากส่วนกลางก่อนดำเนินการ Return เท่านั้น'],
    steps: [
      ['ตรวจสอบก่อน', 'ตรวจสอบประกาศ / รายการ SIM ที่ส่วนกลางเรียกคืนให้ชัดเจน'],
      ['ยังไม่ถูกเรียก = ห้าม Return', 'แยกเก็บ SIM ไว้ที่ช้อป และรอคำสั่งจากส่วนกลาง'],
      ['มีปัญหาให้แจ้งก่อน', 'SIM ใกล้หมดอายุ / ผิดปกติ / ต้องการส่งคืน ให้ประสาน AM หรือส่วนกลางก่อนทุกครั้ง'],
    ],
    rule: 'หลักการเดียวกันทุกช้อป : “ส่วนกลางไม่เรียก = ห้าม Return”',
  },
  hero: {   // Travel World 1,599 ลด 100 -> 1,499 ต่อถึง ธ.ค. 69 (Nami 10 Dec 2026)
    name: 'Travel World SIM', tagline: 'เที่ยวทั่วโลก เชื่อมต่อทุกเส้นทาง', period: '1–31 ธ.ค. 2569',
    pack: 'SIM GO TRAVEL Worldwide · 15 GB | 30 วัน', was: 1599, now: 1499, off: 100, esim: true,
    matcodes: ['3000106115'],
    code: 'AAR4196', codeName: 'Promotion Clearance SIM GO Travel Worldwide 15GB 30D', codeFrom: '2026-12-01', codeTo: '2026-12-31', codeOff: 100,
  },
  cards: [
    { key: 'ready', color: '#9b3fc4', title: 'ซิมพร้อมใช้', fit: 'เหมาะกับลูกค้าที่ต้องการ “ซื้อแล้วใช้ได้ทันที”', items: [
      { label: '200 บ. · 4Mbps 50GB · 30 วัน', note: 'Pre-EOL', warn: true, matcodes: ['3000096033'] },
      { label: '299 บ. · 10Mbps 80GB · 30 วัน', note: 'FUP 1Mbps', hot: true, matcodes: ['3000143640', '3000143639'] },
      { label: '790 บ. · 15Mbps 100GB/รอบ · 3 รอบ', matcodes: ['3000122197', '3000121749', '3000122167', '3000143083'] },
      { label: '1,450 บ. · 15Mbps 100GB/รอบ · 6 รอบ', matcodes: ['3000122198', '3000121750', '3000122168', '3000143084'] },
      { label: '2,750 บ. · 15Mbps 100GB/รอบ · 12 รอบ', note: 'Festive ทรู: 127GB/รอบ ถึง 15 ม.ค.', hot: true, matcodes: ['3000122199', '3000122191', '3000122169', '3000143085'] },
    ], foot: 'อายุแพ็ก 3 / 6 / 12 รอบ · WiFi ไม่จำกัด' },
    { key: 'mass', color: '#d42a2a', title: 'ซิม Mass 49 บาท (เติม VAS)', fit: 'ENTRY SIM · เน้นลูกค้าเริ่มต้น / เติมแพ็กต่อ', items: [
      { label: '49 บ. · ใช้งานเริ่มต้น 5 วัน', note: 'Max speed 3GB + WiFi', hot: true, matcodes: ['3000104161', '3000142906'] },
    ], foot: 'เติมเงินสะสม 150 บาท/เดือน เพื่อรับสิทธิพิเศษต่อเนื่อง · True: On-net + WiFi 30 วัน | dtac: Social 4Mbps 30 วัน' },
    { key: 'tourist', color: '#1f9a4a', title: 'Tourist SIM · นักท่องเที่ยวต่างชาติที่มาเที่ยวไทย', fit: '8 วัน: Short Stay | 15–30 วัน: Long Stay', items: [
      { label: '499 บ. · 8 วัน', matcodes: ['3000121950', '6000017536', '6000018585'] },
      { label: '699 บ. · 15 วัน', matcodes: ['3000098815', '6000017537'] },
      { label: '1,199 บ. · 30 วัน', matcodes: ['3000103252', '6000017538'] },
    ], foot: '5G เต็มสปีด ไม่อั้น ไม่ลดสปีด · โทรทุกเครือข่าย 24 ชม. (ครั้งละ 15 นาที) + โทรต่างประเทศ 100 นาที · WiFi ไม่จำกัด · เลือกแพ็กตามระยะเวลาพำนักในไทย' },
    { key: 'travel', color: '#2a5fd4', title: 'SIM TRAVEL · ลูกค้าคนไทยเดินทางไปต่างประเทศ', fit: 'เลือกแพ็กตาม “ประเทศปลายทาง + จำนวนวันเดินทาง”', items: [
      { label: '399 บ. · 6GB / 10 วัน · Asia–Australia', matcodes: ['3000106113', '6000017531'] },
      { label: '549 บ. · 12GB / 10 วัน · Asia–Australia', matcodes: ['3000114724'] },
      { label: '899 บ. · 6GB / 15 วัน · Worldwide', matcodes: ['3000106114'] },
      { label: '1,499 บ. · 15GB / 30 วัน · Worldwide', note: 'โปรลด 100 บาท (ปกติ 1,599)', hot: true, matcodes: ['3000106115'] },
    ], foot: '' },
  ],
  // รายละเอียดซิมแต่ละแพ็ก (จาก Monthly Business Steering) — Stock / ขายต่อสัปดาห์ / Cover Week คำนวณจากข้อมูลจริง
  sheets: [
    { title: 'รวมซิมทรูพร้อมใช้', color: '#9b3fc4', packs: [
      { price: 200, mat: '3000096033', desc: 'SIM,PRE,TMH2 READY 4MBPS50GB_VAS MULTI', tag: 'Pre-EOL', life: '30 วัน', net: '4Mbps 50GB', call: 'โทรในเครือข่าย (ฟรี 60 นาที/ครั้ง โทรเกินนาทีละ 25 สต. ไม่รวม VAT)', perk: 'WiFi ไม่จำกัด' },
      { price: 299, mat: '3000143640', desc: 'SIM,PRE,TMH2 NET READY2 _VAS MUL', tag: 'ใหม่ แทน 200 บ.', life: '30 วัน', net: '10 Mbps 80GB (FUP 1 Mbps)', call: 'โทรทุกเครือข่าย (ฟรี 15 นาที/ครั้ง โทรเกินนาทีละ 99 สต. ไม่รวม VAT)', perk: 'WiFi ไม่จำกัด · ต่อแพ็กสำเร็จในเดือน 2–6 รับเน็ต 10Mbps เพิ่มอีก 20GB' },
      { price: 790, mat: '3000122197', desc: 'SIM,PRE,TMH2 15MBPS100G3M SW_VAS MULTI', life: '3 รอบ (รอบละ 30 วัน)', net: '15Mbps 100 GB ต่อรอบ (FUP 128 Kbps)', call: 'โทรในเครือข่าย (ฟรีสูงสุด 15 นาที/ครั้ง โทรเกินนาทีละ 99 สต. ไม่รวม VAT) · โทรนอกเครือข่าย 60 นาทีต่อรอบ', perk: 'WiFi ไม่จำกัด' },
      { price: 1450, mat: '3000122198', desc: 'SIM,PRE,TMH2 15MBPS100G6M SW_VAS MULTI', life: '6 รอบ (รอบละ 30 วัน)', net: '15Mbps 100 GB ต่อรอบ (FUP 128 Kbps)', call: 'โทรในเครือข่าย (ฟรีสูงสุด 15 นาที/ครั้ง โทรเกินนาทีละ 99 สต. ไม่รวม VAT) · โทรนอกเครือข่าย 60 นาทีต่อรอบ', perk: 'WiFi ไม่จำกัด' },
      { price: 2750, mat: '3000122199', tag: 'Festive 4 ธ.ค.–15 ม.ค. 127GB/รอบ', desc: 'SIM,PRE,TMH2 15MBPS100G12M SW_VAS MULTI', life: '12 รอบ (รอบละ 30 วัน)', net: '15Mbps 100 GB ต่อรอบ (FUP 128 Kbps)', call: 'โทรในเครือข่าย (ฟรีสูงสุด 15 นาที/ครั้ง โทรเกินนาทีละ 99 สต. ไม่รวม VAT) · โทรนอกเครือข่าย 60 นาทีต่อรอบ', perk: 'WiFi ไม่จำกัด' } ] },
    { title: 'รวมซิมดีแทคพร้อมใช้ (คงกระพัน+)', color: '#7a3fa8', packs: [
      { price: 790, mat: '3000143083', desc: 'SIM,PRE,TMH3 KKP 15MB 3M 790 TSHOP_VAS', life: '3 รอบ (รอบละ 30 วัน)', net: '15Mbps 100 GB ต่อรอบ (FUP 128 Kbps)', call: 'โทรในเครือข่าย (ฟรีสูงสุด 15 นาที/ครั้ง โทรเกินนาทีละ 99 สต. ไม่รวม VAT) · โทรนอกเครือข่าย 60 นาทีต่อรอบ', perk: 'WiFi ไม่จำกัด' },
      { price: 1450, mat: '3000143084', desc: 'SIM,PRE,TMH3 KKP 15MB 6M 1450 TSHOP_VAS', life: '6 รอบ (รอบละ 30 วัน)', net: '15Mbps 100 GB ต่อรอบ (FUP 128 Kbps)', call: 'โทรในเครือข่าย (ฟรีสูงสุด 15 นาที/ครั้ง โทรเกินนาทีละ 99 สต. ไม่รวม VAT) · โทรนอกเครือข่าย 60 นาทีต่อรอบ', perk: 'WiFi ไม่จำกัด' },
      { price: 2750, mat: '3000143085', desc: 'SIM,PRE,TMH3 KKP 15MB 12M 2750 TSHOP_VAS', life: '12 รอบ (รอบละ 30 วัน)', net: '15Mbps 100 GB ต่อรอบ (FUP 128 Kbps)', call: 'โทรในเครือข่าย (ฟรีสูงสุด 15 นาที/ครั้ง โทรเกินนาทีละ 99 สต. ไม่รวม VAT) · โทรนอกเครือข่าย 60 นาทีต่อรอบ', perk: 'WiFi ไม่จำกัด' } ] },
    { title: 'รวมซิม Mass 49 บาท (เติม VAS)', color: '#d42a2a', packs: [
      { price: 49, mat: '3000104161', desc: 'SIM,PRE,TMH2 HELLO_VAS MULTI', tag: 'ทรู · ฮัลโหล', life: '5 วัน', net: 'Max speed 3GB + Wi-Fi', perk: 'เติมเงินสะสม 150 บาท/เดือน → โทรฟรีในเครือข่าย 30 วัน + Wi-Fi ฟรี 30 วัน' },
      { price: 49, mat: '3000142906', desc: 'SIM,PRE,TMH3 NET TSHOP_VAS', tag: 'ดีแทค · แฮปปี้เน็ต', life: '5 วัน', net: 'Max speed 3GB + Wi-Fi', perk: 'เติมเงินสะสม 150 บาท/เดือน → เล่น FB, LINE, X, Instagram, Messenger ฟรีที่ 4Mbps 30 วัน' } ] },
    { title: 'Tourist SIM · นักท่องเที่ยวต่างชาติที่มาเที่ยวไทย', color: '#1f9a4a', packs: [
      { price: 499, mat: '3000121950', desc: 'SIM,PRE,TMH2 INFINITE 8D SH WW_VAS MULTI', life: '8 วัน', net: 'เน็ต 5G เต็มสปีด ไม่อั้น ไม่ลดสปีด', call: 'โทรทุกเครือข่าย 24 ชม. (ครั้งละ 15 นาที) · โทรฟรีต่างประเทศ 100 นาที', perk: 'WiFi ไม่จำกัด', who: 'กลุ่มที่อยู่สั้น 3–8 วัน เช่น Asia จีน มาเลเซีย ญี่ปุ่น' },
      { price: 699, mat: '3000098815', desc: 'SIM,PRE,TMH2 INFINITE 15DAY_VAS MULTI', life: '15 วัน', net: 'เน็ต 5G เต็มสปีด ไม่อั้น ไม่ลดสปีด', call: 'โทรทุกเครือข่าย 24 ชม. (ครั้งละ 15 นาที) · โทรฟรีต่างประเทศ 100 นาที', perk: 'WiFi ไม่จำกัด', who: 'กลุ่มที่อยู่นาน 15 วันขึ้นไป เช่น Europe / Russia หรือ Middle East' },
      { price: 1199, mat: '3000103252', desc: 'SIM,PRE,TMH2 INFINITE 30DAY V2_VAS MULTI', life: '30 วัน', net: 'เน็ต 5G เต็มสปีด ไม่อั้น ไม่ลดสปีด', call: 'โทรทุกเครือข่าย 24 ชม. (ครั้งละ 15 นาที) · โทรฟรีต่างประเทศ 100 นาที', perk: 'WiFi ไม่จำกัด', who: 'กลุ่มที่อยู่นาน 15 วันขึ้นไป เช่น Europe / Russia หรือ Middle East' } ] },
    { title: 'SIM TRAVEL · ลูกค้าคนไทยเดินทางไปต่างประเทศ', color: '#2a5fd4', packs: [
      { price: 399, mat: '3000106113', desc: 'SIM,PRE,TMH2 GOTRAVEL ASIA_VAS MULTI', zone: 'Asia · Australia', life: '6 GB | 10 วัน' },
      { price: 549, mat: '3000114724', desc: 'SIM,PRE,TMH2 GOTRAVEL ASIA V1_VAS MULTI', zone: 'Asia · Australia', life: '12 GB | 10 วัน' },
      { price: 899, mat: '3000106114', desc: 'SIM,PRE,TMH2 GOTRAVEL W 15D_VAS MULTI', zone: 'Worldwide', life: '6 GB | 15 วัน' },
      { price: 1599, mat: '3000106115', desc: 'SIM,PRE,TMH2 GOTRAVEL W 30D_VAS MULTI', zone: 'Worldwide', life: '15 GB | 30 วัน', tag: 'ธ.ค. ลดเหลือ 1,499' } ] },
  ],
};

(() => {
  const css = `
.pm-fest { border-top: 6px solid #e31b23; display: grid; gap: var(--cds-gap-md); }
.pm-fh { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: flex-start; }
.pm-fh h3 { margin: 2px 0 4px; font-size: 22px; font-weight: 700; } .pm-fh p { margin: 0; font-size: 14px; }
.pm-ftag { color: #e31b23; font-weight: 700; font-size: 13px; letter-spacing: .04em; }
.pm-fch { background: #fbd96a; color: #1a1a1a; border-radius: 10px; padding: 8px 14px; text-align: center; } .pm-fch b { display: block; font-size: 13px; } .pm-fch span { font-weight: 700; font-size: 16px; }
.pm-fimg { width: 100%; height: auto; border-radius: 10px; border: 1px solid var(--color-border-line); }
.pm-ftiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: var(--cds-gap-sm); }
.pm-ft { border: 1px solid var(--color-border-line); border-radius: 10px; padding: 10px 12px; display: grid; gap: 2px; } .pm-ft span { font-size: 12.5px; color: var(--color-fg-muted); } .pm-ft b { font-size: 24px; font-variant-numeric: tabular-nums; } .pm-ft small { font-size: 12px; color: var(--color-fg-muted); }
.pm-fnote { margin: 0; font-size: 13px; line-height: 1.6; color: var(--color-fg-muted); } .pm-fnote b { color: var(--color-fg); }
.pm-fh4 { margin: 4px 0 0; font-size: 17px; color: #0a4f8a; }
.pm-fg { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 30rem), 1fr)); gap: var(--cds-gap-md); }
.pm-fgd { margin: 0; border: 1px solid var(--color-border-line); border-radius: 10px; padding: 10px; display: grid; gap: 8px; align-content: start; }
.pm-fimg, .pm-fgd img { cursor: zoom-in; }
.pm-zoom { position: fixed; inset: 0; z-index: 9999; background: rgba(0,0,0,.85); display: grid; place-items: center; padding: 12px; cursor: zoom-out; overflow: auto; } .pm-zoom img { max-width: none; width: min(1500px, 200vw); height: auto; }
@media (min-width: 900px) { .pm-zoom img { width: min(1500px, 96vw); } }
.pm-fgd ol { margin: 4px 0 0; padding-left: 20px; font-size: 13px; line-height: 1.55; } .pm-fgd img { width: 100%; height: auto; border-radius: 8px; }
.pm-notice { border: 1px solid #e9a3a8; background: color-mix(in srgb, #d42a2a 7%, var(--color-panel)); border-radius: var(--cds-radius); padding: var(--cds-pad-lg); display: grid; gap: var(--cds-gap-md); }
.pm-tag { justify-self: start; background: var(--color-fg); color: var(--color-bg); font-size: 12px; font-weight: 600; letter-spacing: .04em; padding: 3px 10px; border-radius: 6px; }
.pm-notice h3 { margin: 0; font-size: 20px; font-weight: 600; }
.pm-notice h3 span { display: block; color: var(--color-bad); font-size: 16px; margin-top: 2px; }
.pm-alert { display: flex; gap: var(--cds-gap-md); align-items: center; }
.pm-alert i { flex: none; width: 36px; height: 36px; border-radius: 50%; background: #d42a2a; color: #fff; font-style: normal; font-weight: 700; font-size: 20px; display: grid; place-items: center; }
.pm-alert b { display: block; font-size: 15px; }
.pm-alert small { color: var(--color-fg-muted); font-size: 13px; }
.pm-steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: var(--cds-gap-sm); }
.pm-step { background: var(--color-panel); border: 1px solid var(--color-border-line); border-radius: var(--cds-radius); padding: var(--cds-pad-md); display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; }
.pm-step em { grid-row: span 2; width: 26px; height: 26px; border-radius: 50%; background: #c8a46a; color: #fff; font-style: normal; font-weight: 600; display: grid; place-items: center; font-size: 13px; }
.pm-step:nth-child(2) em { background: #d42a2a; }
.pm-step b { font-size: 14px; } .pm-step span { font-size: 13px; color: var(--color-fg-muted); line-height: 1.45; }
.pm-rule { background: var(--color-fg); color: var(--color-bg); text-align: center; font-weight: 600; border-radius: var(--cds-radius); padding: var(--cds-pad-sm) var(--cds-pad-md); font-size: 14px; }
.pm-hero { border: 1px solid var(--color-border-line); border-left: 6px solid #d42a2a; background: var(--color-panel); border-radius: var(--cds-radius); padding: var(--cds-pad-lg); display: grid; grid-template-columns: 1fr auto; gap: var(--cds-gap-md); align-items: center; }
.pm-hero h3 { margin: 0; font-size: 22px; font-weight: 600; } .pm-hero h3 small { font-size: 14px; font-weight: 500; color: var(--color-fg-muted); margin-left: 6px; }
.pm-hero p { margin: 0; font-size: 13.5px; color: var(--color-fg-muted); line-height: 1.6; }
.pm-price { text-align: right; } .pm-price s { color: var(--color-fg-muted); font-size: 14px; } .pm-price b { display: block; font-size: 30px; line-height: 1.1; color: #d42a2a; font-weight: 700; } .pm-price span { font-size: 12.5px; }
.pm-code { margin-top: 6px !important; padding: 8px 10px; border-radius: 8px; background: color-mix(in srgb, #2a5fd4 8%, transparent); border: 1px dashed color-mix(in srgb, #2a5fd4 45%, transparent); color: var(--color-fg) !important; } .pm-code b { font-size: 15px; } .pm-ok { color: var(--color-ok); }
.pm-badge { display: inline-block; font-size: 11.5px; font-weight: 600; padding: 1px 7px; border-radius: 999px; background: color-mix(in srgb, #d42a2a 14%, transparent); color: var(--color-bad); margin-left: 4px; vertical-align: 1px; }
.pm-badge.w { background: color-mix(in srgb, #b7791f 16%, transparent); color: var(--color-warn); }
.pm-badge.g { background: color-mix(in srgb, #2a5fd4 14%, transparent); color: #2a5fd4; }
.pm-card { border-left: 5px solid var(--pm-c); min-width: 0; overflow-x: auto; }
.pm-card h3 { color: var(--pm-c); }
.pm-fit { font-size: 12.5px; font-weight: 600; color: #fff; background: var(--pm-c); border-radius: 6px; padding: 4px 10px; justify-self: start; }
.pm-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 32rem), 1fr)); gap: var(--cds-gap-md); }
.pm-tbl { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.pm-tbl td:first-child { white-space: normal; width: 100%; }
.pm-tbl td:not(:first-child) { white-space: nowrap; }
.pm-tbl th { font-weight: 500; color: var(--color-fg-muted); font-size: 12px; text-align: right; padding: 4px 6px; border-bottom: 1px solid var(--color-border-line); white-space: nowrap; }
.pm-tbl th:first-child, .pm-tbl td:first-child { text-align: left; padding-left: 0; }
.pm-tbl td { padding: 6px; border-bottom: 1px solid var(--color-border-line); text-align: right; vertical-align: top; font-variant-numeric: tabular-nums; }
.pm-tbl td:first-child small { display: block; color: var(--color-fg-muted); font-size: 11.5px; }
.pm-tbl tr.tot td { font-weight: 600; border-bottom: 0; }
.pm-zero { color: var(--color-bad); }
.pm-sheet { border-top: 5px solid var(--pm-c); }
.pm-sheet h3 { color: var(--pm-c); }
.pm-st { width: 100%; border-collapse: collapse; font-size: 13px; table-layout: fixed; min-width: 640px; }
.pm-st th, .pm-st td { border: 1px solid var(--color-border-line); padding: 6px 8px; text-align: center; vertical-align: middle; line-height: 1.45; }
.pm-st th:first-child, .pm-st td:first-child { width: 8.5rem; text-align: left; font-weight: 600; background: color-mix(in srgb, var(--color-fg) 5%, transparent); }
.pm-st thead th { background: var(--color-fg); color: var(--color-bg); font-size: 17px; font-weight: 700; }
.pm-st thead th:first-child { background: var(--color-fg); color: var(--color-bg); font-size: 13px; }
.pm-st td.mat { font-variant-numeric: tabular-nums; font-weight: 600; }
.pm-st td small { display: block; color: var(--color-fg-muted); font-size: 11px; }
.pm-st tr.live td { font-variant-numeric: tabular-nums; font-weight: 600; background: color-mix(in srgb, var(--pm-c) 6%, transparent); }
.pm-st tr.live td:first-child { background: color-mix(in srgb, var(--pm-c) 12%, transparent); }
.pm-cv-low { color: var(--color-bad); } .pm-cv-high { color: var(--color-warn); }
.pc .pm-sheet .pm-st td, .pc .pm-sheet .pm-st th { white-space: normal !important; overflow-wrap: anywhere; }
.pc .pm-sheet .pm-st thead th { background: var(--color-fg) !important; color: var(--color-bg) !important; text-align: center !important; font-size: 17px; font-weight: 700; }
.pc .pm-sheet .pc-scroll { max-height: none !important; }
.pc .pm-sheet .pm-st thead th:first-child { text-align: left !important; font-size: 13px; }
.pc .pm-sheet .pm-st thead tr.pm-pic th { background: transparent !important; color: inherit !important; border: 0 !important; padding: 6px 4px 10px !important; vertical-align: bottom; }
.pm-sheet tr.pm-pic img { display: block; margin: 0 auto; height: 150px; width: auto; max-width: 100%; object-fit: contain; border-radius: 6px; box-shadow: 0 2px 8px rgba(0,0,0,.18); }
@media (max-width: 700px) { .pm-sheet tr.pm-pic img { height: 96px; } }
.pm-sheet tr.pm-d { display: none; } .pm-sheet.open tr.pm-d { display: table-row; }
.pm-i { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; margin-left: 6px; border-radius: 50%; border: 1px solid var(--pm-c); color: var(--pm-c); background: var(--color-panel); font: italic 600 11px/1 var(--font-anthropic-sans, sans-serif); cursor: pointer; vertical-align: 1px; padding: 0; }
.pm-i.on, .pm-i:hover { background: var(--pm-c); color: #fff; }
.pm-dbox { border: 1px solid color-mix(in srgb, var(--pm-c) 45%, var(--color-border-line)); border-left: 4px solid var(--pm-c); border-radius: var(--cds-radius); padding: 10px 14px; display: grid; grid-template-columns: 8.5rem 1fr; gap: 4px 12px; font-size: 13px; line-height: 1.5; }
.pm-dbox h4 { grid-column: 1 / -1; margin: 0 0 4px; font-size: 15px; color: var(--pm-c); }
.pm-dbox dt { color: var(--color-fg-muted); } .pm-dbox dd { margin: 0; }
.pm-all { justify-self: start; font: inherit; font-size: 12px; color: var(--pm-c); background: none; border: 1px solid color-mix(in srgb, var(--pm-c) 45%, transparent); border-radius: 999px; padding: 4px 12px; cursor: pointer; }
@media (max-width: 560px) { .pm-dbox { grid-template-columns: 1fr; } .pm-dbox dt { margin-top: 4px; } }
@media (max-width: 560px) { .pm-hero { grid-template-columns: 1fr; } .pm-price { text-align: left; } }
`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  document.addEventListener('click', (e) => { const im = e.target.closest && e.target.closest('.pm-fimg, .pm-fgd img'); if (!im) return;   // tap a campaign picture -> full size
    const z = document.createElement('div'); z.className = 'pm-zoom'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', 'ภาพขยาย · แตะเพื่อปิด'); const i = new Image(); i.src = im.src; i.alt = im.alt; z.append(i); z.onclick = () => z.remove(); document.body.append(z); });
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nf = (v) => Math.round(v).toLocaleString('en-US');
  const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const monTH = (m) => TH[+m.slice(5, 7) - 1] + ' ' + (+m.slice(0, 4) + 543);

  dash.draw('promo_board', (el) => {
    const P = window.PROMO, N = P.notice, H = P.hero || null;
    const p = window.PC ? PC.P() : { area: 'ALL', stype: 'ALL', shop: 'ALL' };
    const shops = (window.PC && PC.rows('shops')) || [];
    const sm = new Map(shops.map((r) => [String(r.shop), r]));
    const okShop = (s) => { if (p.shop !== 'ALL') return String(s) === String(p.shop); const r = sm.get(String(s)); if (!r) return p.area === 'ALL' && p.stype === 'ALL';
      return window.PCin(r.area, p.area) && (p.stype === 'ALL' || r.stype === p.stype); };
    const sales = (window.PC && PC.rows('sales_daily')) || [];
    const month = P.month;
    const q = new Map(), n = new Map(), stock = new Map();
    let lastDate = '';
    for (const r of sales) { const d = String(r.date); if (d.slice(0, 7) !== month) continue; if (d > lastDate) lastDate = d; if (!okShop(r.shop)) continue;
      q.set(r.matcode, (q.get(r.matcode) || 0) + +r.units); n.set(r.matcode, (n.get(r.matcode) || 0) + +r.net); }
    for (const r of ((window.PC && PC.rows('stock_by_shop')) || [])) { if (!okShop(r.shop)) continue; stock.set(r.matcode, (stock.get(r.matcode) || 0) + +r.qty); }
    const sum = (m, codes) => codes.reduce((a, c) => a + (m.get(c) || 0), 0);
    const scope = p.shop !== 'ALL' ? 'สาขา ' + esc((sm.get(String(p.shop)) || {}).name || p.shop) : (p.area === 'ALL' ? 'ทุกภาค' : esc(p.area)) + (p.stype === 'ALL' ? '' : ' · ' + esc(p.stype));
    const asof = lastDate ? 'ยอดขาย ' + monTH(month) + ' ถึง ' + (+lastDate.slice(8, 10)) + ' ' + TH[+lastDate.slice(5, 7) - 1] : 'ยังไม่มียอดขายเดือน ' + monTH(month);
    const hq = H ? sum(q, H.matcodes) : 0, hs = H ? sum(stock, H.matcodes) : 0;
    let hcU = 0, hnU = 0; if (H && H.code) for (const r of sales) { const d = String(r.date); if (d < H.codeFrom || d > H.codeTo || !okShop(r.shop) || !H.matcodes.includes(String(r.matcode))) continue; const u = +r.units; if (!u) continue; if ((+r.disc || 0) / u >= H.codeOff * 0.9) hcU += u; else hnU += u; }
    const row = (it) => { const a = sum(q, it.matcodes), b = sum(n, it.matcodes), s = sum(stock, it.matcodes);
      const badge = it.note ? ' <span class="pm-badge' + (it.warn ? ' w' : it.hot ? '' : ' g') + '">' + esc(it.note) + '</span>' : '';
      return '<tr><td class="wrap">' + esc(it.label) + badge + '<small>Matcode ' + it.matcodes.map(esc).join(', ') + '</small></td><td>' + nf(a) + '</td><td>' + nf(b) + '</td><td class="' + (s === 0 ? 'pm-zero' : '') + '">' + nf(s) + '</td></tr>'; };
    const card = (c) => { const all = c.items.flatMap((i) => i.matcodes);
      return '<article class="pc-card pm-card" style="--pm-c:' + c.color + '"><h3>' + esc(c.title) + '</h3><span class="pm-fit">' + esc(c.fit) + '</span>'
        + '<table class="pm-tbl"><thead><tr><th>แพ็ก</th><th>QTY เดือนนี้</th><th>Net (บาท)</th><th>Stock</th></tr></thead><tbody>' + c.items.map(row).join('')
        + (c.items.length > 1 ? '<tr class="tot"><td>รวม</td><td>' + nf(sum(q, all)) + '</td><td>' + nf(sum(n, all)) + '</td><td>' + nf(sum(stock, all)) + '</td></tr>' : '') + '</tbody></table>'
        + (c.foot ? '<p>' + esc(c.foot) + '</p>' : '') + '</article>'; };
    // live stock / weekly sales / cover for product sheets
    let maxD = ''; for (const r of sales) if (String(r.date) > maxD) maxD = String(r.date);
    const d28 = maxD ? new Date(Date.parse(maxD + 'T00:00:00Z') - 27 * 864e5).toISOString().slice(0, 10) : '';
    const w28 = new Map(), mtd = new Map(); const curM = maxD.slice(0, 7); if (maxD) for (const r of sales) { const d = String(r.date); if (!okShop(r.shop)) continue; if (d.slice(0, 7) === curM) mtd.set(String(r.matcode), (mtd.get(String(r.matcode)) || 0) + +r.units); if (d < d28 || d > maxD) continue; w28.set(String(r.matcode), (w28.get(String(r.matcode)) || 0) + +r.units); }
    const stA = String((((window.PC && PC.rows('stock_by_shop')) || [])[0] || {}).asof || ''); const dTH = (s) => (s ? (+s.slice(8, 10)) + ' ' + TH[+s.slice(5, 7) - 1] + (s.length > 10 ? ' ' + s.slice(11, 16) + ' น.' : '') : '');
    const wsA = String((((window.PC && PC.rows('watch_serials')) || [])[0] || {}).sales_asof || ''); const salesTo = wsA && wsA.slice(0, 10) === maxD ? dTH(wsA) : dTH(maxD);
    const IMG = window.PROMO_IMG || {};
    const sheet = (S, si) => { const ks = S.packs; const same = (f) => ks.every((k) => (k[f] || '') === (ks[0][f] || ''));
      const rowF = (lab, f, cls, vis) => { if (!ks.some((k) => k[f])) return ''; const tr = '<tr' + (vis ? '' : ' class="pm-d"') + '>'; if (ks.length > 1 && same(f)) return tr + '<td>' + lab + '</td><td colspan="' + ks.length + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(ks[0][f]) + '</td></tr>';
        return tr + '<td>' + lab + '</td>' + ks.map((k) => '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(k[f] || '–') + '</td>').join('') + '</tr>'; };
      const live = ks.map((k) => { const s = stock.get(k.mat) || 0, w = (w28.get(k.mat) || 0) / 4; return { s, w, m: mtd.get(k.mat) || 0, cv: w > 0 ? s / w : null }; });
      return '<article class="pc-card pm-sheet" data-si="' + si + '" style="--pm-c:' + S.color + '"><h3>' + esc(S.title) + '</h3><div class="pc-scroll"><table class="pm-st"><thead>' + (ks.some((k) => IMG[k.mat]) ? '<tr class="pm-pic"><th></th>' + ks.map((k) => '<th>' + (IMG[k.mat] ? '<img src="' + IMG[k.mat] + '" alt="ปกซิม ' + esc(k.mat) + '" loading="lazy">' : '') + '</th>').join('') + '</tr>' : '') + '<tr><th>ราคา</th>' + ks.map((k) => '<th>' + nf(k.price) + ' บ.</th>').join('') + '</tr></thead><tbody>'
        + '<tr><td>Mat code</td>' + ks.map((k, ki) => '<td class="mat">' + esc(k.mat) + '<button type="button" class="pm-i" data-k="' + ki + '" aria-label="ดูรายละเอียดแพ็ก ' + nf(k.price) + ' บาท" title="ดูรายละเอียด">i</button>' + (k.tag ? '<small>' + esc(k.tag) + '</small>' : '') + '</td>').join('') + '</tr>'
        + rowF('Description', 'desc') + rowF('พื้นที่ใช้งาน', 'zone') + rowF('ใช้ได้นาน', 'life', '', true) + rowF('เน็ต', 'net') + rowF('โทร', 'call') + rowF('สิทธิพิเศษ', 'perk') + rowF('ลูกค้าเป้าหมาย', 'who')
        + '<tr class="live"><td>Stock shop<small>ณ ' + esc(dTH(stA)) + '</small></td>' + live.map((x) => '<td class="' + (x.s === 0 ? 'pm-zero' : '') + '">' + nf(x.s) + ' unit</td>').join('') + '</tr>'
        + '<tr class="live"><td>ยอดขายเดือนนี้<small>' + esc(monTH(curM)) + ' ถึง ' + esc(salesTo) + '</small></td>' + live.map((x) => '<td>' + nf(x.m) + ' unit</td>').join('') + '</tr>'
        + '<tr class="live"><td>Sales per Week<small>เฉลี่ย 28 วันล่าสุด</small></td>' + live.map((x) => '<td>' + (x.w ? (x.w < 10 ? x.w.toFixed(1) : nf(x.w)) : '0') + ' unit</td>').join('') + '</tr>'
        + '<tr class="live"><td>Cover Week<small>Stock ÷ ขาย/สัปดาห์ (28 วัน)</small></td>' + live.map((x) => '<td class="' + (x.cv == null ? '' : x.cv < 2 ? 'pm-cv-low' : x.cv > 26 ? 'pm-cv-high' : '') + '">' + (x.cv == null ? (x.s ? 'ยังไม่มียอด' : '–') : x.cv.toFixed(2)) + '</td>').join('') + '</tr>'
        + '</tbody></table></div><div class="pm-dbox" hidden></div><button type="button" class="pm-all">ดูรายละเอียดทุกแพ็ก</button></article>'; };

    // ---- Festive campaign block: artwork + live numbers since the campaign start + the "ซิมรายปีหมด" guides
    const festiveHtml = () => { const F = P.festive; if (!F) return ''; const B = window.PROMO_BANNER || {};
      const fTo = F.to < maxD ? F.to : maxD, inF = (d) => d >= F.from && d <= fTo;
      const qF = new Map(), sh = new Map(); for (const r of sales) { const d = String(r.date); if (!inF(d) || !okShop(r.shop)) continue; qF.set(String(r.matcode), (qF.get(String(r.matcode)) || 0) + +r.units); }
      for (const r of ((window.PC && PC.rows('stock_by_shop')) || [])) { if (!okShop(r.shop)) continue; const o = sh.get(String(r.shop)) || sh.set(String(r.shop), new Map()).get(String(r.shop)); o.set(String(r.matcode), (o.get(String(r.matcode)) || 0) + +r.qty); }
      const yA = [...F.yearly.true, ...F.yearly.dtac], st = (codes) => sum(stock, codes), so = (codes) => codes.reduce((a, c) => a + (qF.get(c) || 0), 0);
      const tile = (lab, v, sub, cls) => '<div class="pm-ft"><span>' + lab + '</span><b class="' + (cls || '') + '">' + v + '</b><small>' + sub + '</small></div>';
      // shops out of yearly SIMs: which still hold Mass SIMs to sell the yearly pack with
      const out = []; for (const [c, m] of sh) { const g = (codes) => codes.reduce((a, k) => a + (m.get(k) || 0), 0); const isD = /dtac/i.test((sm.get(c) || {}).stype || '');
        const yr = g(yA); if (yr > 0) continue; const ms = g(F.mass.true) + g(F.mass.dtac); out.push({ c, n: (sm.get(c) || {}).name || c, ms, isD }); }
      out.sort((a, b) => (a.ms > 0) - (b.ms > 0) || a.n.localeCompare(b.n));
      const noMass = out.filter((x) => x.ms <= 0), withMass = out.filter((x) => x.ms > 0);
      const lst = (a) => a.slice(0, 40).map((x) => esc(x.n) + (x.ms ? ' (' + nf(x.ms) + ')' : '')).join(' · ') + (a.length > 40 ? ' …' : '');
      return '<article class="pc-card pm-fest"><div class="pm-fh"><div><span class="pm-ftag">' + esc(F.tag) + '</span><h3>' + esc(F.head) + '</h3><p>' + esc(F.deal) + '</p></div><div class="pm-fch"><b>' + esc(F.channel) + '</b><span>' + esc(F.period) + '</span></div></div>'
        + (B[F.img] ? '<img class="pm-fimg" loading="lazy" src="' + B[F.img] + '" alt="' + esc(F.head + ' · ' + F.deal) + '">' : '')
        + '<div class="pm-ftiles">'
        + tile('ขายซิมทรูรายปี 2,750', nf(so(F.yearly.true)), 'ชิ้น ตั้งแต่ 4 ธ.ค. · Stock ' + nf(st(F.yearly.true)))
        + tile('ขายซิมดีแทคคงกระพัน 2,750', nf(so(F.yearly.dtac)), 'ชิ้น ตั้งแต่ 4 ธ.ค. · Stock ' + nf(st(F.yearly.dtac)))
        + tile('Stock ซิม Mass ทรู 49', nf(st(F.mass.true)), 'ฮัลโหล / โซเชียล / ทรูไอดี · ใช้คู่ JN785', st(F.mass.true) ? '' : 'pm-zero')
        + tile('Stock ซิม Happy Net 49', nf(st(F.mass.dtac)), 'ใช้คู่แพ็ก 21234586', st(F.mass.dtac) ? '' : 'pm-zero')
        + tile('สาขาที่ซิมรายปีหมด', nf(out.length), 'มีซิม Mass ขายแทนได้ ' + nf(withMass.length) + ' · ไม่มีทั้งคู่ ' + nf(noMass.length), noMass.length ? 'pm-zero' : '') + '</div>'
        + (out.length ? '<p class="pm-fnote">' + (noMass.length ? '<b class="pm-zero">ไม่มีทั้งซิมรายปีและซิม Mass:</b> ' + lst(noMass) + '<br>' : '') + (withMass.length ? '<b>ซิมรายปีหมด → ใช้ซิม Mass + แพ็กรายปีแทน</b> (Stock ซิม Mass): ' + lst(withMass) : '') + '</p>' : '')
        + '<p class="pm-fnote">สิทธิประโยชน์: ' + esc(F.perks) + ' · นับยอดตั้งแต่ ' + esc(dTH(F.from)) + ' ถึง ' + esc(salesTo) + ' · ' + scope + ' · ยอดแพ็กที่ขายผ่านซิม Mass ไม่แยกในไฟล์ TSM</p>'
        + '<h4 class="pm-fh4">ซิมรายปีหมด? ใช้ซิมกลุ่ม 49 บาท ซื้อแพ็กรายปีได้ ราคาเท่ากัน 2,750 บาท</h4><div class="pm-fg">'
        + F.guides.map((g) => '<figure class="pm-fgd"><figcaption><b>' + esc(g.title) + '</b><ol>' + g.steps.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ol></figcaption>' + (B[g.img] ? '<img loading="lazy" src="' + B[g.img] + '" alt="' + esc(g.title + ': ' + g.steps.join(' · ')) + '">' : '') + '</figure>').join('')
        + '</div></article>'; };
    el.innerHTML = '<div class="pc-head"><h2 class="pc-title">' + esc(P.title) + '</h2><p class="pc-take">' + esc(P.sub) + ' · ตัวเลขในตาราง: ' + asof + ' · ' + scope + ' · Stock ณ ไฟล์ล่าสุด</p></div>'
      + '<div class="pm-notice" role="note"><span class="pm-tag">' + esc(N.tag) + '</span><h3>' + esc(N.head) + '<span>' + esc(N.lead) + '</span></h3>'
      + '<div class="pm-alert"><i aria-hidden="true">!</i><div><b>' + esc(N.box[0]) + '</b><small>' + esc(N.box[1]) + '</small></div></div>'
      + '<div class="pm-steps">' + N.steps.map((s, i) => '<div class="pm-step"><em>' + (i + 1) + '</em><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></div>').join('') + '</div>'
      + '<div class="pm-rule">' + esc(N.rule) + '</div></div>'
      + festiveHtml()
      + (H ? ''
      + '<div class="pm-hero"><div><h3>' + esc(H.name) + '<small>' + esc(H.tagline) + '</small></h3><p>' + esc(H.pack) + (H.esim ? ' · รองรับ eSIM' : '') + ' · Period ' + esc(H.period) + ' · Matcode ' + H.matcodes.map(esc).join(', ')
      + '<br>เดือนนี้ขายได้ <b>' + nf(hq) + '</b> ชิ้น · Stock คงเหลือ <b class="' + (hs === 0 ? 'pm-zero' : '') + '">' + nf(hs) + '</b> ชิ้น (' + scope + ')</p>'
      + (H.code ? '<p class="pm-code">🏷️ Discount Code <b>' + esc(H.code) + '</b> · ' + esc(H.codeName) + ' · ลด ' + nf(H.codeOff) + ' บาท/ชิ้น (ซื้อขั้นต่ำ 1) · ' + esc(H.period)
        + '<br>เดือนนี้: ใช้โค้ดแล้ว <b class="pm-ok">' + nf(hcU) + '</b> ชิ้น · ขายราคาเต็มไม่ได้ใช้โค้ด <b class="' + (hnU ? 'pm-zero' : '') + '">' + nf(hnU) + '</b> ชิ้น' + (hnU ? ' → ย้ำทีมขายให้ใส่โค้ด ' + esc(H.code) + ' ทุกครั้ง' : '') + '</p>' : '') + '</div>'
      + '<div class="pm-price"><s>' + nf(H.was) + ' บาท</s><b>' + nf(H.now) + ' บาท</b><span class="pm-badge">ลด ' + nf(H.off) + ' บาท</span></div></div>'
      : '')
      + '<div class="pm-grid">' + P.cards.map(card).join('') + '</div>'
      + '<h2 class="pc-title" style="font-size:20px;margin-top:8px">รายละเอียดซิมแต่ละแพ็ก</h2><p class="pc-take">ข้อมูลแพ็กจาก Monthly Business Steering · Stock / ขายเฉลี่ยต่อสัปดาห์ (28 วันล่าสุด) / Cover Week คำนวณจากข้อมูลจริงตามตัวกรอง (' + scope + ')</p>'
      + (P.sheets || []).map((S, si) => sheet(S, si)).join('')
      + '<p class="pc-note">QTY / Net = ยอดขายเดือน ' + monTH(month) + ' ของ Matcode ในแต่ละแพ็ก (รวมซิมและ eSIM ที่ราคาเดียวกัน) ตามตัวกรองด้านบน · Stock แดง = ไม่มีของในพื้นที่ที่เลือก ควรขอโยกหรือเบิกเพิ่ม · Cover Week = Stock ÷ ขายเฉลี่ยต่อสัปดาห์ (แดง = ต่ำกว่า 2 สัปดาห์ เสี่ยงของขาด · ส้ม = เกิน 26 สัปดาห์ ของค้าง)</p>';
  });
})();

if (!window.PM_DET_BOUND) { window.PM_DET_BOUND = true;
  const F = [['desc', 'Description'], ['zone', 'พื้นที่ใช้งาน'], ['life', 'ใช้ได้นาน'], ['net', 'เน็ต'], ['call', 'โทร'], ['perk', 'สิทธิพิเศษ'], ['who', 'ลูกค้าเป้าหมาย']];
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.pm-i, .pm-all'); if (!b) return; const art = b.closest('.pm-sheet'); if (!art) return;
    if (b.classList.contains('pm-all')) { const on = art.classList.toggle('open'); b.textContent = on ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียดทุกแพ็ก'; return; }
    const S = (window.PROMO.sheets || [])[+art.dataset.si]; const k = S && S.packs[+b.dataset.k]; const box = art.querySelector('.pm-dbox'); if (!k || !box) return;
    const was = b.classList.contains('on'); art.querySelectorAll('.pm-i.on').forEach((x) => x.classList.remove('on'));
    if (was) { box.hidden = true; return; }
    b.classList.add('on'); box.replaceChildren(); const h = document.createElement('h4'); h.textContent = k.price.toLocaleString('en-US') + ' บาท · ' + k.mat + (k.tag ? ' · ' + k.tag : ''); box.append(h);
    for (const [f, l] of F) { if (!k[f]) continue; const dt = document.createElement('dt'); dt.textContent = l; const dd = document.createElement('dd'); dd.textContent = k[f]; box.append(dt, dd); }
    box.hidden = false; });
}
