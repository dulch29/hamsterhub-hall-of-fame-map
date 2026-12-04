# คู่มือเชื่อมต่อ Map Showcase เข้ากับเว็บหลัก `hamsterhub.co`

เอกสารนี้สรุปขั้นตอนสำหรับทีมที่ดูแล **`https://www.hamsterhub.co/`** เพื่อเชื่อมข้อมูลน้องๆ, รูปภาพ, ข้อความ/ท่าทางของ Hamster (ที่แก้ไขผ่าน Studio) และ AI Guide ให้ทำงานร่วมกันได้แบบเรียลไทม์โดยไม่ต้องแก้โค้ดหรือ redeploy ซ้ำบ่อยๆ

> **อ้างอิงโค้ดล่าสุดบน branch `main` (commit `9ba64b8` ขึ้นไป)**

---

## 1. เชื่อมข้อความ & ท่าทาง Hamster จากส่วนกลาง (ไม่ต้อง Deploy ใหม่เวลาแก้)

เมื่อหัวหน้า/แอดมินแก้ข้อความหรือท่าทางผ่านหน้า Studio (`https://hamsterhub-map-review.vercel.app/?studio=mascot`) ข้อมูลจะถูกบันทึกไว้ที่ **Hamster Public API** (`https://public.api.hamsterquest.com/data/mascot-script`)

เพื่อให้ `hamsterhub.co` ดึงข้อความล่าสุดไปแสดงอัตโนมัติ ให้ทำ 3 ขั้นตอนนี้:

### 1.1 เพิ่ม Environment Variable ฝั่ง Server
- `HAMSTER_API_KEY` = `hk_...` *(ขอ key ตัวเดียวกับโปรเจกต์แผนที่ — **ห้ามใส่ฝั่ง Frontend/Browser เด็ดขาด**)*

### 1.2 เพิ่ม/อัปเดต API Route `GET /api/mascot-script`
- ดึงไฟล์ `api/mascot-script.ts` และ `server/mascotScript.ts` (หรือเขียน route handler ฝั่ง server ของเว็บหลักเอง):
  - ยิง `GET https://public.api.hamsterquest.com/data/mascot-script` พร้อม Header `x-api-key: process.env.HAMSTER_API_KEY`
  - ถ้าได้ `404` ให้ส่งค่าเริ่มต้น (`DEFAULT_MASCOT_SCRIPT`) กลับไปแทน
  - ใส่ Cache Header `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600` (5 นาที) + in-memory cache เพื่อลดการยิง API ซ้ำ
  - *(ถ้าจะเปิดหน้า Studio บน `hamsterhub.co` ด้วย ให้รองรับ `PUT /api/mascot-script` + `STUDIO_PASSWORD` ตาม `server/mascotScript.ts` แต่ถ้าแก้ผ่านเว็บ Vercel อย่างเดียว ฝั่ง `hamsterhub.co` ทำแค่ `GET` ก็พอ)*

### 1.3 อัปเดตตัวโหลดฝั่งหน้าบ้าน (`src/mascot/useMascotScript.ts`)
- ดึงโค้ด `src/mascot/useMascotScript.ts` และ `src/mascot/mascotScript.ts` ล่าสุดไปใช้
- ตัวนี้จะอ่านจาก `sessionStorage` cache (5 นาที) → เรียก `GET /api/mascot-script` → และ fallback ไป `/mascot-script.json` อัตโนมัติหาก API ขัดข้อง

---

## 2. แก้รูป Portrait / Avatar / วิดีโอ ไม่ขึ้น

โค้ดในโปรเจกต์นี้อ้างอิงไฟล์สื่อด้วย path จาก root (`/portraits/...`, `/demo/...`, `/projects/...`) ให้ตรวจสอบ 3 จุดนี้:

1. **Copy โฟลเดอร์ `public/` ให้ครบ** ไปไว้ที่ `public/` (root static) ของ `hamsterhub.co`:
   - `public/portraits/` (รูปน้อง เช่น `goten.png`, `latte.png`, `micky.png`, `pun.png`)
   - `public/demo/avatars/` (`avatar-1.png` – `avatar-20.png`)
   - `public/demo/` (สไปรต์ท่าทาง Hamster `explainer-*.png` 12 ท่า และ `guide-*.png`)
   - `public/data/thailand-provinces.geojson`
   - `public/projects/`, `public/logos/`, `public/audio/`, `public/mascot-script.json`
2. **กรณีวางแผนที่ไว้ใต้ Sub-path** (เช่น `hamsterhub.co/hall-of-fame/`):
   - ถ้ารูปยังยิงไปที่ `hamsterhub.co/portraits/...` แล้วขึ้น 404 ให้ตั้งค่า asset rewrite/static หรือปรับ prefix path ให้ตรงกับ root ของไฟล์ static
3. **Content-Security-Policy (CSP):**
   - ถ้ามีลิงก์รูปหรือวิดีโอจากภายนอก (เช่นใน Google Sheet) อย่าลืมอนุญาต `img-src 'self' https:;` และ `media-src 'self' https:;` ใน Header ของเว็บหลักด้วย

---

## 3. ดึงแก้ตำแหน่งกล่องคำพูด Hamster (Optional แต่แนะนำ)

หากพบว่ากล่องคำพูดลอยห่างจากตัว Hamster หรือหางกล่องหลุดเมื่อเปิดรายการด้านขวา:
- อัปเดตฟังก์ชันคำนวณ `setCaptionLayout` ใน `src/ui/CharacterGuides.tsx` และสไตล์ `.explainer__caption` ใน `src/ui/guides.css` (จาก commit `c84bae4` ขึ้นไป)

---

## 4. Checklist ตัวแปร Environment ฝั่ง Server บน `hamsterhub.co`

| ตัวแปร | จำเป็น? | หน้าที่ |
|---|---|---|
| `GOOGLE_SHEET_CSV_URL` | **จำเป็น** | ลิงก์ CSV จาก Google Sheet สำหรับ `/api/hall-of-fame` (ถ้าไม่มีจะแสดงแค่ mock 3 คน) |
| `HAMSTER_API_KEY` | **จำเป็น** | Key (`hk_...`) สำหรับดึงข้อความ/ท่าทาง Hamster จาก Hamster Public API |
| `AI_API_KEY` | แนะนำ | Key ของ MaxPlus (หรือใช้ `GEMINI_API_KEY` แทน) สำหรับ `/api/guide` แชทถามตอบ |
| `AI_API_URL` | Optional | ค่าเริ่มต้นคือ `https://api.maxplus-ai.cc/gpt-luna/v1/chat/completions` |
| `AI_MODEL` | Optional | เช่น `gpt-5.6-luna` หรือ `gpt-6-luna` (ค่าเริ่มต้น `gpt-6-luna`) |
| `AI_REASONING_EFFORT` | Optional | แนะนำ `low` (ค่าเริ่มต้น) เพื่อให้ตอบไว |
| `STUDIO_PASSWORD` | Optional | ใส่เฉพาะกรณีต้องการเปิดให้กด Save จาก `/?studio=mascot` บนโดเมนหลัก |

---

## 5. วิธีเช็กหลัง Deploy เสร็จ

1. เปิด `https://www.hamsterhub.co/api/hall-of-fame` → ต้องได้ JSON รายชื่อน้องๆ จาก Google Sheet (`200 OK`)
2. เปิด `https://www.hamsterhub.co/api/mascot-script` → ต้องได้ JSON ข้อความเดียวกับใน Studio (`200 OK`)
3. เปิดหน้าแผนที่บน `hamsterhub.co` แล้วกดเข้าดูการ์ดน้อง → รูป Portrait และข้อความทักทายของ Hamster ต้องแสดงครบ ไม่มี 404 ใน DevTools Network
