# Laptop MDM: noutbuklarni masofadan bloklash va ochish

Tizim uch qismdan iborat:

```
laptop-mdm/
├── server/      NestJS server + veb-panel (VPS'ga qo'yiladi)
│   ├── src/         API
│   └── public/      veb-panel (brauzerda ochiladi)
└── agent/       Windows agenti (har bir noutbukka o'rnatiladi)
    ├── src/         Electron dasturi (bloklash ekrani)
    └── install/     install.ps1 / uninstall.ps1
```

**Qanday ishlaydi:**
1. Agent har 15 soniyada serverdan "meni bloklash kerakmi?" deb so'raydi.
2. Siz panelda **Bloklash** tugmasini bosasiz. Agent keyingi so'rovda buni bilib oladi va har bir monitorni to'liq yopadigan bloklash ekranini chiqaradi.
3. **Ochish** tugmasini bossangiz, ekran 15 soniya ichida yo'qoladi.
4. Noutbuk bloklangan holatini eslab qoladi: qayta yoqilsa yoki internet uzilsa ham bloklangan holda turadi.
5. Internet bo'lmasa, **oflayn kod** ishlatiladi. Bloklash ekranida `3-482915` kabi so'rov kodi chiqadi. Siz uni panelga kiritasiz va 8 xonali ochish kodini olasiz. Bu kod faqat shu noutbuk va shu bloklash uchun ishlaydi.

---

## 1. Serverni ishga tushirish

Kompyuteringizda Node.js 20 yoki undan yangi versiyasi o'rnatilgan bo'lishi kerak.

```bash
cd server
npm install
cp .env.example .env
```

`.env` faylini to'ldiring:

```bash
# Parol xeshi. Chiqqan qatorni .env ga ko'chiring
npm run hash-password -- MeningKuchliParolim2026

# JWT_SECRET va ENROLL_KEY uchun tasodifiy qatorlar
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
```

Ishga tushiring:

```bash
npm run build
npm start
```

Brauzerda `http://localhost:3000` manzilini oching va login hamda parolingiz bilan kiring.

### VPS'ga qo'yish (haqiqiy ishlatish uchun)

Agentlar serverga internet orqali ulanadi, shuning uchun server internetda bo'lishi va **albatta HTTPS** ishlatishi kerak. Eng oson yo'li Caddy bilan, u SSL sertifikatini o'zi oladi:

1. Domen yoki subdomenni (masalan `mdm.sizningsayt.uz`) VPS IP manziliga yo'naltiring.
2. VPS'da serverni ishga tushiring. Doimiy ishlashi uchun `pm2` qulay:
   ```bash
   npm install -g pm2
   pm2 start dist/main.js --name mdm
   pm2 save && pm2 startup
   ```
3. Caddy o'rnating va `/etc/caddy/Caddyfile` fayliga yozing:
   ```
   mdm.sizningsayt.uz {
       reverse_proxy localhost:3000
   }
   ```
   Keyin `sudo systemctl reload caddy` buyrug'ini bajaring.
4. `3000` portini tashqaridan yoping, faqat 80 va 443 portlari ochiq qolsin.

Ma'lumotlar `server/data/db.json` faylida saqlanadi. Undan vaqti-vaqti bilan zaxira nusxa oling.

---

## 2. Agentni yig'ish (bir marta, Windows kompyuterda)

```powershell
cd agent
npm install
npm run build
```

Natijada `agent\dist\win-unpacked\MdmAgent.exe` paydo bo'ladi.

> Sinab ko'rish uchun o'rnatmasdan ham ishga tushirsa bo'ladi. Biror papkada `config.json` yarating, keyin:
> ```powershell
> $env:MDM_HOME="C:\mdm-test"; npm start
> ```
> `C:\mdm-test\config.json` ichida `{"serverUrl":"http://localhost:3000","enrollKey":"...","contact":"..."}` bo'lsin.

## 3. Noutbukka o'rnatish

`agent` papkasini (ichida `dist\win-unpacked` va `install` bo'lishi kerak) fleshka yoki tarmoq orqali noutbukka ko'chiring. PowerShell'ni **Administrator sifatida** oching:

```powershell
cd agent\install
powershell -ExecutionPolicy Bypass -File .\install.ps1 `
    -ServerUrl "https://mdm.sizningsayt.uz" `
    -EnrollKey "serverdagi ENROLL_KEY" `
    -Contact "Ochish uchun qo'ng'iroq qiling: +998 90 123 45 67"
```

Bir necha soniyadan keyin noutbuk panelda paydo bo'ladi.

O'rnatuvchi quyidagilarni bajaradi:
- dasturni `C:\Program Files\MdmAgent` papkasiga ko'chiradi;
- sozlamalarni `C:\ProgramData\MdmAgent\config.json` fayliga yozadi (oddiy foydalanuvchi uni faqat o'qiy oladi);
- Task Scheduler'ga vazifa qo'shadi: agent tizimga kirishda ishga tushadi va har daqiqada tekshiriladi. Kimdir jarayonni Task Manager'da o'chirsa, u bir daqiqa ichida qayta ishga tushadi va bloklashni tiklaydi.

Soat yonidagi qulf belgisi foydalanuvchiga noutbuk masofadan boshqarilishini ko'rsatib turadi.

**Olib tashlash:** `uninstall.ps1` (Administrator sifatida).

Log fayli: `C:\ProgramData\MdmAgent\data\agent.log`

---

## 4. Panelda ishlash

| Tugma | Nima qiladi |
|---|---|
| **+ Noutbuk qo'shish** | Noutbukka o'rnatish buyrug'ini tayyor holda ko'rsatadi (server manzili va kalit bilan) |
| **To'lovlar** | Mijoz, oylik to'lov jadvali, "To'landi" belgisi |
| **Bloklash** | Xabar yozasiz (ixtiyoriy), noutbuk 15 soniya ichida bloklanadi. Oflayn bo'lsa, internetga ulanishi bilan bloklanadi |
| **Ochish** | Noutbuk 15 soniya ichida ochiladi |
| **Oflayn kod** | Internet yo'q bo'lsa: ekrandagi so'rov kodini kiritasiz va 8 xonali ochish kodini olasiz |
| **Nomi** | "DESKTOP-8F3K2" o'rniga "Ali, buxgalteriya" kabi nom beradi |
| **O'chirish** | Qurilmani ro'yxatdan o'chiradi. Avval agentni noutbukdan olib tashlang |

Oflayn kodni 5 marta noto'g'ri kiritsa, noutbuk 5 daqiqaga yangi urinishlarni qabul qilmaydi.

---

## 5. Oylik to'lov (nasiya) bo'yicha avtomatik bloklash

1. Noutbuk ro'yxatda paydo bo'lgach, **To'lovlar** tugmasini bosing.
2. Mijozning ismi va telefonini kiritib, **Saqlash** tugmasini bosing.
3. Jadvalni to'ldiring: birinchi to'lov sanasi (masalan `2-yanvar`), necha oy va oylik summa. Keyin **Jadval yaratish** tugmasini bosing. Har oy shu sanada to'lov kutiladi (masalan 2-yanvar, 2-fevral, 2-mart...).
4. To'lov kuni soat 00:00 da (Toshkent vaqti) oy to'lanmagan bo'lsa, noutbuk **avtomatik bloklanadi**. Ekranda qaysi oy qarz ekani va summasi chiqadi.
5. Mijoz to'laganda o'sha oy qatoridagi **To'landi** tugmasini bosing. Boshqa qarz qolmagan bo'lsa, noutbuk 15 soniya ichida **o'zi ochiladi**.

Qo'shimcha qoidalar:
- **Internet bo'lmasa ham bloklanadi.** Agent keyingi to'lov sanasini oldindan biladi. Agar noutbuk 2 daqiqadan ko'proq serverga ulanmagan bo'lsa, sana kelganda o'zi bloklanadi. Internet bor paytda esa qarorni doim server qiladi, shuning uchun noutbuk soatini o'zgartirish yordam bermaydi.
- **Imtiyoz berish.** To'lov sababli bloklangan noutbukni **Ochish** tugmasi yoki oflayn kod bilan qo'lda ochsangiz, u shu oy uchun qayta bloklanmaydi. Keyingi oy muddati kelganda yana tekshiriladi.
- **Qo'lda bloklash.** Siz o'zingiz bloklagan noutbuk to'lov qilinganda avtomatik ochilmaydi, uni o'zingiz ochasiz.
- Jadval sanasi oy oxiriga to'g'ri kelsa (masalan 31), qisqa oylarda oxirgi kunga suriladi (28/29-fevral, 30-aprel).
- Vaqt mintaqasi `.env` dagi `TZ_OFFSET` qatorida belgilanadi (standart: `+05:00`).

---

## 6. Xavfsizlik: bilishingiz shart bo'lgan cheklovlar

Bu birinchi versiya. Oddiy foydalanuvchiga qarshi yaxshi ishlaydi, lekin kompyuterni chuqur biladigan odamni to'xtata olmaydi:

1. **Foydalanuvchiga administrator huquqini bermang.** Administrator agentni o'chirib yuborishi mumkin. Noutbukda oddiy (Standard) foydalanuvchi bo'lsin.
2. **BIOS paroli qo'ying va USB'dan yuklashni o'chiring.** Aks holda Windows'ni qayta o'rnatib yoki boshqa tizimdan yuklab agentni chetlab o'tish mumkin.
3. **BitLocker'ni yoqing.** Shunda diskni boshqa kompyuterga ulab fayllarni o'zgartirib bo'lmaydi.
4. Agent foydalanuvchi nomidan ishlaydi. Shuning uchun dasturlashni biladigan foydalanuvchi `data` papkasidagi kalitni o'qib, o'zi uchun oflayn kod yasashi nazariy jihatdan mumkin.
5. Ctrl+Alt+Del'ni Windows bloklashga ruxsat bermaydi. Undan Task Manager ochilib, agent o'chirilishi mumkin, lekin u bir daqiqa ichida qayta ishga tushadi.

**Keyingi bosqich (kuchliroq himoya):** agentni ikkiga bo'lish kerak:
- **Windows Service** `SYSTEM` huquqi bilan ishlaydi. U kalit va holatni foydalanuvchi o'qiy olmaydigan joyda saqlaydi va serverga o'zi ulanadi.
- **UI-yordamchi** faqat ekranni ko'rsatadi va kiritilgan kodni xizmatga yuboradi.

Shunda 4- va 5-banddagi muammolar yo'qoladi. Kerak bo'lsa, buni ham yozib beraman.

**Muhim:** bu tizimni faqat o'zingizga tegishli noutbuklarda yoki foydalanuvchining roziligi bilan ishlating (masalan, kompaniya noutbuki yoki shartnoma asosida berilgan qurilma).
