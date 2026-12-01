# Laptop MDM 2.0: nasiya noutbuklarni masofadan boshqarish

Bu tizim nasiyaga (bo'lib to'lashga) berilgan Windows noutbuklarni masofadan boshqaradi. Oylik to'lov kechiksa, noutbuk avtomatik bloklanadi, to'lov qilinganda esa o'zi ochiladi. Bitta tizimda bir nechta do'kon ishlay oladi.

```
laptop-mdm/
├── server/      NestJS server + veb-panel + SQLite baza (VPS'ga qo'yiladi)
└── agent/       Windows agenti (har bir noutbukka o'rnatiladi)
```

## Imkoniyatlar

| | |
|---|---|
| **Do'konlar** | Har bir do'kon o'z login va paroli bilan kiradi va faqat o'z noutbuklarini ko'radi. Bosh admin do'konlarni boshqaradi |
| **Sotuvchilar** | Do'kon egasi sotuvchi qo'shadi. Sotuvchi to'lov qabul qiladi, lekin bloklay, o'chira, jadvalni o'zgartira olmaydi |
| **To'lov jadvali** | Oylik jadval tuziladi. Har bir oyni tahrirlash, oy qo'shish va o'chirish mumkin |
| **Qisman to'lov** | Mijoz 300 ming olib kelsa, 300 ming yoziladi. Ortiqcha summa keyingi oylarga o'tadi |
| **Avtomatik bloklash** | To'lov kuni o'tib, **imtiyoz kunlari** ham tugasa, noutbuk bloklanadi. Internet bo'lmasa ham bloklanadi |
| **Eslatma** | To'lovdan N kun oldin noutbukda kichik eslatma oynasi chiqadi |
| **Bloklash ekrani** | Qarz summasi, do'kon telefoni, to'lov usuli (Click/Payme/karta) va oflayn ochish kodi ko'rsatiladi |
| **Hisobot** | Oylik tushum, qarzdorlar, yaqin to'lovlar, kim qancha qabul qilgani. **Excel** ga yuklab olish mumkin |
| **Qidiruv/filtr** | Ism, telefon yoki noutbuk bo'yicha qidirish. Filtrlar: qarzdorlar, to'lovi yaqinlar, bloklanganlar, oflayn |
| **Telegram** | Bloklanganda, to'lov qabul qilinganda va har kuni ertalab do'kon egasiga xabar keladi |
| **Masofadan o'chirish** | To'lov yopilganda agent noutbukdan o'zini olib tashlaydi |
| **Avto-yangilanish** | Agentning yangi versiyasi barcha noutbuklarga o'zi o'rnatiladi |
| **Bir bosishli o'rnatuvchi** | Do'kon paneldan `.exe` faylni yuklab oladi va noutbukda ikki marta bosadi |
| **Baza va zaxira** | SQLite baza. Har kuni avtomatik zaxira olinadi va oxirgi 14 kuni saqlanadi. Bosh admin zaxirani yuklab ola oladi |

---

## 1. Server

**Kerak:** Node.js **22.13 yoki undan yangi** (24 LTS tavsiya qilinadi). Baza Node.js ichidagi SQLite bo'lgani uchun alohida o'rnatish shart emas.

```bash
cd server
npm install
cp .env.example .env          # Windows'da: copy .env.example .env
npm run hash-password -- BoshAdminParoli2026
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
`.env` faylida `ADMIN_PASSWORD_HASH` va `JWT_SECRET` qatorlarini to'ldiring. Keyin:

```bash
npm run build
npm start
```

`http://localhost:3000` manzilini oching va **bosh admin** sifatida kiring. Keyin **"+ Do'kon qo'shish"** orqali avval o'zingizning do'koningizni qo'shing, chiqib, do'kon logini bilan kiring.

### Eski versiyadan yangilash
- `server/data/db.json` bo'lsa, birinchi ishga tushishda u **avtomatik ravishda bazaga ko'chiriladi** va fayl `db.json.imported` deb qayta nomlanadi.
- Do'konlarsiz versiyadagi noutbuklar **"Asosiy do'kon"** (login `dokon1`) ga tushadi. Bosh admin panelida **Tahrirlash** orqali bu do'konga parol qo'ying.
- Eski agentlar ishlashda davom etadi. Yangi imkoniyatlar (eslatma, to'lov usuli, masofadan o'chirish) uchun ularni yangi agent bilan qayta o'rnating. Keyingi safar esa avto-yangilanish ishlaydi.

### VPS'ga qo'yish
Noutbuklar serverga internet orqali ulanadi, shuning uchun server **HTTPS** bilan internetda bo'lishi kerak.
1. Domenni (masalan, `mdm.sizningsayt.uz`) VPS IP manziliga yo'naltiring.
2. Serverni `pm2` bilan ishga tushiring:
   ```bash
   npm i -g pm2 && pm2 start npm --name mdm -- start && pm2 save && pm2 startup
   ```
3. Caddy o'rnating. `/etc/caddy/Caddyfile` fayliga yozing:
   ```
   mdm.sizningsayt.uz {
       reverse_proxy localhost:3000
   }
   ```
4. `3000` portini tashqaridan yoping.

**Zaxira:** `server/data/backups/` papkasida har kuni nusxa olinadi. Bosh admin panelidagi **"Zaxira yuklab olish"** tugmasi bilan zaxirani o'z kompyuteringizga ham saqlab turing, chunki server butunlay buzilsa, papkadagi nusxalar ham yo'qoladi.

### Telegram (ixtiyoriy)
1. Telegram'da **@BotFather** ga yozing: `/newbot` buyrug'i bilan bot yarating va tokenni oling.
2. Tokenni `.env` dagi `TELEGRAM_BOT_TOKEN=` qatoriga qo'ying va serverni qayta ishga tushiring.
3. Har bir do'kon egasi **Sozlamalar → "Telegram'ni ulash"** tugmasini bosib, botda **Start** ni bosadi.

---

## 2. Agent (Windows)

### Yig'ish (Windows kompyuterda, bir marta)
```powershell
cd agent
npm install
npm run build                  # → dist\win-unpacked\MdmAgent.exe
```

### Bir bosishli o'rnatuvchi (tavsiya etiladi)
```powershell
set MDM_SERVER_URL=https://mdm.sizningsayt.uz
npm run build:installer        # → dist\MdmAgent-Setup.exe
npm run pack-update            # → dist\MdmAgent-2.0.0.zip
```
Ikkala faylni serverga ko'chiring va server papkasida bajaring:
```bash
npm run publish-agent -- MdmAgent-2.0.0.zip MdmAgent-Setup.exe
```
Shundan keyin har bir do'kon panelda **"+ Noutbuk qo'shish" → "O'rnatuvchini yuklab olish"** tugmasini bosadi. Fayl `MdmAgent-Setup_<do'kon kaliti>.exe` nomi bilan yuklanadi. Uni noutbukda ikki marta bosish kifoya. **Fayl nomini o'zgartirmang**, chunki do'kon kaliti shu nomning ichida.

### PowerShell bilan o'rnatish (muqobil yo'l)
Panelda "+ Noutbuk qo'shish" ni oching, u yerdagi buyruqni nusxalang va uni noutbukda **Administrator** PowerShell'da `agent\install` papkasida bajaring.

### Noutbukni tayyorlash (muhim)
- Noutbukda **sizning** administrator hisobingiz parol bilan qolsin. Mijoz esa **Standard** hisobda ishlasin.
- BIOS paroli qo'ying va USB'dan yuklashni o'chiring. Windows Pro bo'lsa, BitLocker'ni ham yoqing.
- Mijoz bilan **shartnoma** tuzing: noutbukda bloklash dasturi borligi va to'lov kechiksa noutbuk bloklanishi unda yozilgan bo'lsin.

### Noutbukda nima o'rnatiladi
| | |
|---|---|
| `C:\Program Files\MdmAgent` | Dastur |
| `C:\ProgramData\MdmAgent\config.json` | Server manzili va kalit (foydalanuvchi faqat o'qiy oladi) |
| `C:\ProgramData\MdmAgent\bin\` | `update.ps1` va `uninstall.ps1` (faqat administrator o'zgartira oladi) |
| `C:\ProgramData\MdmAgent\data\` | Holat va loglar (`agent.log`, `updater.log`) |
| Vazifa **MdmAgent** | Foydalanuvchi kirganda ishga tushadi va har daqiqada tekshiriladi. Kimdir agentni o'chirsa, u qayta ishga tushadi |
| Vazifa **MdmAgentUpdater** | `SYSTEM` huquqi bilan har 10 daqiqada ishlaydi: yangilanishlarni o'rnatadi va masofadan o'chirish buyrug'ini bajaradi |

### Yangi versiya chiqarish
1. `agent/package.json` dagi `version` ni oshiring, masalan `2.0.1`.
2. `npm run build`, `npm run pack-update` va (xohlasangiz) `npm run build:installer` ni bajaring.
3. Serverda `npm run publish-agent -- MdmAgent-2.0.1.zip MdmAgent-Setup.exe` ni bajaring.

Noutbuklar 10 daqiqa ichida yangi versiyani yuklab oladi, SHA-256 bo'yicha tekshiradi va o'rnatadi.

### To'lov yopilganda
Panelda noutbuk qatoridagi **Yana → "Agentni o'chirish (to'lov yopildi)"** ni tanlang. Noutbuk keyingi ulanishda ekranni ochadi va 10 daqiqa ichida agent o'zini olib tashlaydi. Shundan keyin noutbukni **"Ro'yxatdan o'chirish"** mumkin. Agar noutbuk qo'lingizda bo'lsa, `uninstall.ps1` ni administrator sifatida ishga tushirib ham olib tashlash mumkin.

### Kod imzosi (antivirus uchun)
Ekranni to'liq yopadigan dasturni Windows Defender shubhali deb topishi mumkin. Bunga yo'l qo'ymaslik uchun **kod imzolash (code signing) sertifikati** oling (Sectigo, DigiCert va boshqalar; OV sertifikat yiliga taxminan 100–300 $). Yig'ishdan oldin:
```powershell
set CSC_LINK=C:\path\sertifikat.pfx
set CSC_KEY_PASSWORD=parol
npm run build:installer
```
`electron-builder` `.exe` fayllarni o'zi imzolaydi. Imzosiz versiyani esa avval bir nechta noutbukda sinab ko'ring.

---

## 3. Panelda ishlash

**Do'kon egasi:**
- **Noutbuklar** bo'limi: qidiruv va filtr. Har bir qatorda Bloklash/Ochish, To'lovlar va **Yana** menyusi bor (oflayn kod, nomini o'zgartirish, agentni o'chirish, ro'yxatdan o'chirish).
- **To'lovlar** oynasi: mijoz ma'lumotlari, jadval yaratish, **to'lov qabul qilish** (qisman ham bo'ladi), oyni tahrirlash, oy qo'shish va to'lovni bekor qilish.
- **Hisobot** bo'limi: oylik tushum, kutilgan to'lovlar, qarzdorlar va yaqin to'lovlar. Ma'lumotni Excel'ga yuklab olish mumkin.
- **Sozlamalar** bo'limi: telefon, to'lov usuli, imtiyoz kunlari, eslatma kunlari, Telegram va sotuvchilar.

**Sotuvchi:** noutbuklarni ko'radi, mijoz ma'lumotini yozadi, to'lov qabul qiladi va hisobotni ko'radi. Uning har bir amali tarixda uning logini bilan yoziladi.

**Bosh admin:** do'kon qo'shadi, tahrirlaydi, faolsizlantiradi va zaxira yuklab oladi.

### Bloklash qoidalari
- To'lov kuni 00:00 + **imtiyoz kunlari** o'tgach, oy to'liq to'lanmagan bo'lsa, noutbuk bloklanadi.
- Qarz to'liq yopilganda noutbuk avtomatik ochiladi.
- To'lov sababli bloklangan noutbukni qo'lda **Ochish** yoki **oflayn kod** bilan ochsangiz, u shu oy uchun qayta bloklanmaydi (imtiyoz hisoblanadi).
- O'zingiz qo'lda bloklagan noutbuk to'lov qilinganda avtomatik ochilmaydi.
- Internet bo'lmasa ham noutbuk to'lov kuni o'zi bloklanadi. Internet bor paytda qarorni doim server qiladi, shuning uchun noutbuk soatini o'zgartirish yordam bermaydi.

---

## 4. Xavfsizlik va cheklovlar

1. Mijozga **administrator huquqini bermang**. BIOS parolini qo'ying va BitLocker'ni yoqing.
2. Asosiy agent foydalanuvchi nomidan ishlaydi. Dasturlashni biladigan foydalanuvchi `data` papkasidagi kalitni o'qib, o'zi uchun oflayn kod yasashi nazariy jihatdan mumkin.
3. Ctrl+Alt+Del orqali agentni o'chirish mumkin, lekin u bir daqiqada qayta ishga tushadi va holatni tiklaydi.
4. Avto-yangilanish HTTPS va SHA-256 bilan himoyalangan. Shunga qaramay, **server buzib kirilsa**, buzg'unchi barcha noutbuklarga o'z faylini yubora oladi. Shuning uchun serverni yangilab turing, kuchli parol qo'ying va SSH'ga faqat kalit bilan kiring.

**Keyingi bosqich:** asosiy agentni ham `SYSTEM` huquqli Windows Service'ga o'tkazish. Ekranni foydalanuvchi sessiyasidagi kichik dastur ko'rsatadi, kalitlar va holat esa foydalanuvchi o'qiy olmaydigan joyda turadi. Shunda 2- va 3-banddagi muammolar yo'qoladi. Bu qism Windows'da qurilib, sinab ko'rilishi kerak.

**Muhim:** tizimni faqat o'zingizga tegishli noutbuklarda yoki mijozning **yozma roziligi** bilan ishlating.
