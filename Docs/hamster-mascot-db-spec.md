# ข้อกำหนดข้อมูลใน Database สำหรับ Hamster Mascot (Hamster Studio)

เอกสารนี้สรุปโครงสร้างข้อมูล, Validation Rules และรูปแบบการอ่าน/เขียน (API + Cache) สำหรับเก็บข้อความและท่าทาง Animation ของ Hamster Mascot (`src/mascot/mascotScript.ts`) เพื่อให้ทีม Database ออกแบบตาราง/Collection และ Endpoint รองรับได้ตรงกัน

---

## 1. ภาพรวมและลักษณะการใช้งาน (Access Pattern)

- **ขนาดข้อมูลรวม:** เล็กมาก (~1–2 KB ต่อ 1 ชุดสคริปต์)
- **พฤติกรรมการอ่าน (Read-heavy):** ผู้เข้าชมเว็บแผนที่ทุกคนจะอ่านข้อมูลนี้ตอนโหลดหน้าแรก (`/`)
  - ควรมี **Cache** (เช่น In-Memory / CDN `s-maxage=300` / Browser `sessionStorage`) เพื่อลดการยิง DB ซ้ำๆ
  - หน้าแก้ไข (`/?studio=mascot`) ควรอ่านแบบข้าม Cache (`?fresh=1` หรือ `Cache-Control: no-store`) เพื่อเห็นข้อมูลล่าสุดเสมอ
- **พฤติกรรมการเขียน (Write-rare):** แก้ไขเฉพาะผู้ดูแลระบบ/หัวหน้าผ่านหน้า Studio (`PUT`) และควรใช้ Optimistic Locking (`revision` / `version`) กันการบันทึกทับกัน

---

## 2. โครงสร้างข้อมูลที่แนะนำ (Schema)

### แบบที่ A: เก็บเป็น 1 Document (แนะนำสำหรับ MongoDB / NoSQL / JSONB)

```json
{
  "_id": "default",
  "version": 1,
  "revision": "uuid-or-etag-string",
  "updatedAt": "2026-12-04T00:00:00.000Z",
  "events": {
    "intro": {
      "text": "หวัดดี! **ฉันคือ Hamster Guide**\nถามหาผลงานได้เลยนะ",
      "pose": "auto"
    },
    "hover": {
      "text": "",
      "pose": "auto"
    },
    "drag": {
      "text": "",
      "pose": "auto"
    },
    "province": {
      "text": "{province} มีน้องที่ได้รับรางวัลถึง {count} คนเลยนะ!\nเลือกคนที่สนใจได้เลย",
      "pose": "auto"
    },
    "provinceEmpty": {
      "text": "{province} ยังไม่มีข้อมูลผู้ได้รับรางวัล",
      "pose": "auto"
    },
    "viewAll": {
      "text": "เลือกคนที่สนใจได้เลย",
      "pose": "auto"
    },
    "student": {
      "text": "นี่คือ {name}! เจ้าของผลงาน \"{project}\"",
      "pose": "auto"
    },
    "studentCompetition": {
      "text": "นี่คือ {name}! จากรายการ {competition}",
      "pose": "auto"
    },
    "studentNoWork": {
      "text": "นี่คือ {name}! เลือกดูผลงานได้เลย",
      "pose": "auto"
    },
    "presentation": {
      "text": "เลื่อนดูสไลด์หรือเปิด PDF ได้เลย",
      "pose": "auto"
    }
  }
}
```

### แบบที่ B: เก็บเป็น 1 แถวต่อ 1 Event (ทางเลือกสำหรับ SQL / Relational DB)

| คอลัมน์ | ชนิดข้อมูล | รายละเอียด |
|---|---|---|
| `event_key` | `VARCHAR(40)` (PK) | ชื่อ key ของเหตุการณ์ (ดูตารางหัวข้อ 4) |
| `text` | `VARCHAR(240)` | ข้อความที่แสดง (บังคับ `""` สำหรับ `drag`) |
| `pose` | `VARCHAR(16)` | ค่าท่าทาง (`"auto"` หรือ 1 ใน 12 ท่า) |
| `revision` | `VARCHAR(64)` / `INT` | เวอร์ชันสำหรับ Optimistic Locking |
| `updated_at` | `TIMESTAMP` | เวลาที่แก้ไขล่าสุด |

---

## 3. รายละเอียดฟิลด์และกฎการตรวจสอบ (Validation)

| ฟิลด์ | Type | เงื่อนไข / Validation |
|---|---|---|
| `version` | `number` | ค่าคงที่ `1` (schema version) |
| `revision` | `string` | string แบบสุ่ม (เช่น UUID หรือ Hash) เปลี่ยนทุกครั้งที่บันทึก เพื่อเช็ก `409 Conflict` |
| `updatedAt` | `Date / ISO8601` | เวลาที่อัปเดตล่าสุดฝั่ง Server |
| `events` | `Object` | Key ต้องอยู่ในรายการ `MascotEventKey` ที่กำหนดเท่านั้น (ตัด key แปลกปลอมทิ้ง) |
| `events[key].text` | `string` | ยาวไม่เกิน **240 ตัวอักษร**, แปลง `\r\n` เป็น `\n`, ตัด control characters ยกเว้น `\n`, ตัดช่องว่างหัวท้าย, และสำหรับ `drag` บังคับเป็น `""` เสมอ (หากข้อความเป็น `""` หน้าเว็บจะซ่อนกล่องคำพูด) |
| `events[key].pose` | `string` | ต้องเป็น `"auto"` หรือ 1 ใน 12 ค่าของ `MascotPose` เท่านั้น |

---

## 4. รายการ Event ทั้งหมด (`MascotEventKey`)

### 4.1 Event ที่ใช้งานจริงบน Production (10 รายการ)

| `event_key` | ชื่อในหน้า Studio | จังหวะที่แสดง | แก้ข้อความได้? | ตัวแปรที่ใช้ได้ในข้อความ | รองรับ `**ตัวหนา**` | ค่าเริ่มต้น (`text` / `pose`) |
|---|---|---|---|---|---|---|
| `intro` | ทักทายตอนเปิดเว็บ | แสดงครั้งแรกเมื่อเปิดหน้าแผนที่ | ได้ | *(ไม่มี)* | ได้ | `"หวัดดี! **ฉันคือ Hamster Guide**\nถามหาผลงานได้เลยนะ"` / `auto` (`talk`) |
| `hover` | ตอนเอาเมาส์ชี้ | เมื่อนำเมาส์มาชี้ที่ตัว Hamster (ถ้าเว้นว่าง `""` จะแสดงจุด `...`) | ได้ | *(ไม่มี)* | ไม่ | `""` / `auto` (`curious`) |
| `drag` | ตอนลากตัว Hamster | ขณะกดค้างและลากตัว Hamster บนหน้าจอ | **ไม่ได้** (`""`) | *(ไม่มี)* | ไม่ | `""` / `auto` (`roll`) |
| `province` | เลือกจังหวัด | เมื่อกดเลือกจังหวัดที่มีน้องได้รับรางวัล | ได้ | `{province}`, `{count}` | ไม่ | `"{province} มีน้องที่ได้รับรางวัลถึง {count} คนเลยนะ!\nเลือกคนที่สนใจได้เลย"` / `auto` (`argue`) |
| `provinceEmpty` | จังหวัดที่ยังไม่มีข้อมูล | เมื่อกดเลือกจังหวัดที่ยังไม่มีผู้ได้รับรางวัล | ได้ | `{province}` | ไม่ | `"{province} ยังไม่มีข้อมูลผู้ได้รับรางวัล"` / `auto` (`argue`) |
| `viewAll` | ดูรายชื่อทั้งหมด | เมื่อเปิดรายชื่อน้องทั้งหมดในจังหวัด | ได้ | `{province}`, `{count}` | ไม่ | `"เลือกคนที่สนใจได้เลย"` / `auto` (`point`) |
| `student` | เปิดการ์ดน้อง (มีผลงาน) | เมื่อกดเปิดการ์ดน้องที่มีชื่อผลงาน | ได้ | `{name}`, `{project}`, `{province}` | ไม่ | `'นี่คือ {name}! เจ้าของผลงาน "{project}"'` / `auto` (สลับท่า) |
| `studentCompetition` | เปิดการ์ดน้อง (มีแต่รายการแข่ง) | เมื่อเปิดการ์ดน้องที่มีรายการแข่งแต่ไม่มีชื่อโปรเจกต์ | ได้ | `{name}`, `{competition}`, `{province}` | ไม่ | `"นี่คือ {name}! จากรายการ {competition}"` / `auto` (สลับท่า) |
| `studentNoWork` | เปิดการ์ดน้อง (ยังไม่มีผลงาน) | เมื่อเปิดการ์ดน้องที่ยังไม่มีข้อมูลผลงาน/รายการแข่ง | ได้ | `{name}`, `{province}` | ไม่ | `"นี่คือ {name}! เลือกดูผลงานได้เลย"` / `auto` (สลับท่า) |
| `presentation` | เปิดดูผลงาน | เมื่อกดเปิดดูสไลด์ / วิดีโอ / PDF ผลงาน | ได้ | `{name}`, `{project}`, `{competition}` | ไม่ | `"เลื่อนดูสไลด์หรือเปิด PDF ได้เลย"` / `auto` (`talk`) |

### 4.2 Event ที่กำลังพัฒนา (Upcoming / WIP — ยังไม่ขึ้น Production)

| `event_key` | ชื่อในหน้า Studio | จังหวะที่แสดง | แก้ข้อความได้? | ตัวแปรที่ใช้ได้ | รองรับ `**ตัวหนา**` | ค่าเริ่มต้น |
|---|---|---|---|---|---|---|
| `mapEventSlash` | เหตุการณ์พิเศษ: รอยฟัน Re//Slash | เอฟเฟกต์พิเศษบนแผนที่ | ได้ | `{province}`, `{project}` | ได้ | `"เฮ้ย!! เมื่อกี้ที่{province}มีรอยฟันดาบแวบขึ้นมา!! ไปดู **{project}** กันเถอะ!"` / `startle` |

---

## 5. ค่า `pose` ที่รองรับทั้งหมด (13 ค่า)

ไฟล์รูปอยู่ที่ `public/demo/explainer-<pose>.png` (และ `guide-<pose>.png`):

| ค่าใน DB (`pose`) | ความหมาย | หมายเหตุ |
|---|---|---|
| `auto` | อัตโนมัติ (ตามระบบเดิม) | เลือกท่าให้เหมาะกับแต่ละ event อัตโนมัติ |
| `pet` | ยืนปกติ | |
| `walk1` | เดินก้าว 1 | |
| `walk2` | เดินก้าว 2 | |
| `talk` | พูด | |
| `back` | หันหลัง | |
| `jump` | กระโดด | |
| `argue` | เถียง / อธิบาย | |
| `cry` | ร้องไห้ | |
| `roll` | กลิ้ง | |
| `curious` | สงสัย / ว้าว | |
| `point` | ชี้ | |
| `startle` | ตกใจ | |

*(หมายเหตุ: ขณะตัว Hamster กำลังเดิน หรือตกใจจากการชน ระบบจะใช้ท่าเดิน/ตกใจตามจริงก่อน ไม่ถูก override ทับ)*

---

## 6. ข้อกำหนด API และ Cache สำหรับเชื่อมต่อกับ Frontend

1. **`GET /api/mascot-script`**
   - **Response `200`:** `{ "script": { "version": 1, "events": { ... } }, "sha": "<revision>" }`
   - **Cache:**
     - สำหรับหน้าแผนที่ปกติ: แนะนำ `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=3600` (5 นาที) + In-memory cache ฝั่ง Server เพื่อลดโหลด DB
     - สำหรับหน้า Studio (`?fresh=1`): ข้าม Cache (`Cache-Control: no-store`) และอ่านค่าล่าสุดจาก DB เสมอ
2. **`PUT /api/mascot-script`**
   - **Request Body:** `{ "password": "<STUDIO_PASSWORD>", "script": { ... }, "sha": "<revision>" }`
   - **Security:** ตรวจรหัสผ่านฝั่ง Server แบบ constant-time (`401` ถ้าผิด) และเช็ก `sha` เทียบกับ `revision` ใน DB (`409 Conflict` หากไม่ตรง)
   - **Response `200`:** `{ "sha": "<new_revision>" }` พร้อมล้าง/อัปเดต In-memory cache ทันที
3. **Fallback ฝั่งหน้าบ้าน:** หาก API ตอบ error หรือติดต่อไม่ได้ หน้าเว็บจะใช้ค่าใน `public/mascot-script.json` และค่าเริ่มต้นในโค้ดแทนโดยอัตโนมัติ (หน้าเว็บไม่ล่ม)
