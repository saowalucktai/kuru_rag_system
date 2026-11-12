# Nuxt คืออะไร และโปรเจกต์ KURU นี้ทำอะไรบ้าง

> เอกสารนี้เขียนไว้สำหรับอธิบายให้คนที่ไม่เคยรู้จัก Nuxt มาก่อน เข้าใจภาพรวมได้เร็ว ๆ
> พร้อมช่วงท้ายมี Q&A ที่เผื่อไว้สำหรับคำถามที่มักถูกถามบ่อย

---

## 1. Nuxt คืออะไร (แบบเข้าใจง่าย)

**Nuxt** คือ "เฟรมเวิร์ก" ที่สร้างอยู่บน **Vue.js** อีกที คล้าย ๆ กับที่ **Next.js** สร้างอยู่บน **React**

พูดง่าย ๆ:

| | ตัวพื้นฐาน (Library) | เฟรมเวิร์กที่ครบเครื่องกว่า |
|---|---|---|
| ฝั่ง React | React | **Next.js** |
| ฝั่ง Vue | Vue | **Nuxt** |

ถ้าใช้ Vue เปล่า ๆ เราต้องมานั่งตั้งค่า routing, การทำ SSR (Server-Side Rendering), โครงสร้างโฟลเดอร์ ฯลฯ เอง
Nuxt จัดเตรียมสิ่งเหล่านี้ให้ "พร้อมใช้" ตั้งแต่แรก แค่สร้างไฟล์ตามโครงสร้างที่กำหนด ระบบจะจัดการที่เหลือให้อัตโนมัติ

### จุดเด่นหลักของ Nuxt
- **File-based Routing** — สร้างไฟล์ในโฟลเดอร์ `pages/` แค่นั้นก็กลายเป็น URL ของเว็บแล้ว ไม่ต้องตั้งค่า Router เอง
- **SSR (Server-Side Rendering)** — หน้าเว็บ render เป็น HTML ที่ server ก่อนส่งไปให้ browser ทำให้เว็บโหลดเร็ว และ SEO ดีกว่าเว็บที่ render ด้วย JavaScript ล้วน ๆ
- **มี Backend ในตัว (Nitro Server)** — เขียน API ของเราเองได้ในโฟลเดอร์ `server/` โดยไม่ต้องมี backend แยกเป็นโปรเจกต์อื่น
- **Auto-import** — component, composable (ฟังก์ชันช่วยเหลือ) ถูก import ให้อัตโนมัติ ไม่ต้องเขียน `import` เองทุกไฟล์

---

## 2. เทียบกับ Next.js (เพราะโปรเจกต์นี้ย้ายมาจากตรงนั้น)

โปรเจกต์ KURU เดิมเป็น **Next.js + React** แล้วย้ายมาเป็น **Nuxt + Vue** ทั้งระบบ (ทั้งหน้าเว็บและ API backend)

| สิ่งที่ทำ | Next.js (ของเดิม) | Nuxt (ของใหม่) |
|---|---|---|
| หน้าเว็บ | React component (`.tsx`) | Vue component (`.vue`) |
| เก็บ state ในหน้า | `useState`, `useEffect` | `ref`, `computed`, `onMounted` |
| สร้างหน้าใหม่ | ไฟล์ใน `app/*/page.tsx` | ไฟล์ใน `app/pages/*.vue` |
| เขียน API ของเราเอง | `app/api/*/route.ts` | `server/api/*.ts` |
| เช็ค login ก่อนเข้าหน้า admin | `middleware.ts` | `server/middleware/admin-auth.ts` |
| ตัวแปรลับ (.env) | `process.env.XXX` | `useRuntimeConfig()` |
| CSS/Tailwind | เหมือนกันเกือบหมด | เหมือนกันเกือบหมด (ใช้ Tailwind ทั้งคู่) |

**สรุปสั้น ๆ**: concept เหมือนกันแทบทุกอย่าง แค่เปลี่ยน "ภาษาเขียน component" จาก React (JSX) เป็น Vue (Template + `<script setup>`)

---

## 3. โครงสร้างโปรเจกต์ KURU

```
kuru/
├── app/                        ← ทุกอย่างที่ผู้ใช้ "เห็น" (frontend)
│   ├── app.vue                 ← จุดเริ่มต้นของแอป (เหมือน layout หลัก)
│   ├── pages/                  ← แต่ละไฟล์ = 1 หน้าเว็บ (routing อัตโนมัติ)
│   │   ├── index.vue           ← หน้าแรก "/" (เด้งไป /admin ทันที)
│   │   ├── auth/login.vue      ← หน้า login "/auth/login"
│   │   └── admin/
│   │       ├── index.vue       ← หน้าแอดมินหลัก "/admin"
│   │       └── overview.vue    ← หน้า Chat History "/admin/overview"
│   ├── components/
│   │   └── Notification.vue    ← กล่อง popup แจ้งเตือน เรียกใช้ซ้ำได้ทุกหน้า
│   └── assets/css/main.css     ← CSS หลัก + ฟอนต์ + Tailwind
│
├── server/                      ← ทุกอย่างที่เป็น "หลังบ้าน" (backend)
│   ├── api/                     ← API endpoint ของเราเอง (เรียกผ่าน /api/...)
│   │   ├── auth/login.post.ts   ← ตรวจ username/password, ออก cookie
│   │   ├── upload.post.ts       ← รับไฟล์ PDF ส่งต่อให้ n8n
│   │   ├── store.get.ts         ← ดึงรายชื่อไฟล์ที่อัปโหลดแล้ว
│   │   ├── rag.get.ts / rag.post.ts ← อ่าน/แก้ System Prompt ของ RAG
│   │   ├── get-pdf.post.ts      ← ขอลิงก์ไฟล์ PDF จาก n8n
│   │   ├── file-content.post.ts← ขอเนื้อหาไฟล์แบบ text
│   │   ├── delete-doc.delete.ts← ลบไฟล์เอกสาร
│   │   ├── logs.get.ts          ← ดึง Activity Log
│   │   └── chat-logs.get.ts     ← ดึงประวัติแชทมาแสดงใน dashboard
│   ├── middleware/
│   │   └── admin-auth.ts        ← เช็คว่ามี cookie login ก่อนเข้า /admin ทุกครั้ง
│   └── utils/
│       └── security.ts          ← ฟังก์ชันช่วยด้านความปลอดภัย (validate ชื่อไฟล์, สร้าง/ตรวจ token)
│
├── public/                      ← ไฟล์ static เข้าถึงตรง ๆ ได้ เช่น /image/logo.png
├── nuxt.config.ts               ← ไฟล์ตั้งค่าหลักของทั้งโปรเจกต์
└── .env                         ← ตัวแปรลับ (รหัสผ่าน, URL ของ n8n, API key) — ไม่ขึ้น git
```

**กฎจำง่าย ๆ**: ถ้าเป็นสิ่งที่ "ผู้ใช้เห็นบนจอ" → อยู่ใน `app/`  ถ้าเป็นสิ่งที่ "ทำงานลับ ๆ อยู่หลังบ้าน (คุยกับ n8n, เช็ค password)" → อยู่ใน `server/`

---

## 4. โปรเจกต์นี้ (KURU) ทำอะไรบ้าง

KURU คือระบบแอดมินสำหรับจัดการ **RAG (Retrieval-Augmented Generation) Chatbot** ที่ทำงานร่วมกับ **n8n** (เครื่องมือ automation ที่เป็นสมองจริง ๆ ของระบบ — ไปต่อ Google Gemini, เก็บไฟล์, ทำ embedding ฯลฯ)

หน้าที่ของเว็บแอดมินนี้คือเป็น "รีโมท" ควบคุมระบบ RAG โดยไม่ต้องเข้าไปแก้ n8n ตรง ๆ:

1. **อัปโหลด/ลบไฟล์ PDF** ที่จะใช้เป็นฐานความรู้ของ AI
2. **แก้ไข System Prompt** กำหนดบุคลิก/กฎการตอบของ AI แบบไม่ต้องแก้โค้ด
3. **ดู Activity Log** ว่ามีการอัปโหลดไฟล์ หรือแก้ prompt เมื่อไหร่ ใครทำบ้าง
4. **ดู Chat History Dashboard** (`/admin/overview`) — สถิติคำถาม-คำตอบ, อัตราตอบสำเร็จ, feedback (ถูกใจ/ไม่ถูกใจ) จากผู้ใช้จริง พร้อม filter/search
5. **ระบบ Login ป้องกันการเข้าถึง** — ต้อง login ก่อนถึงจะเข้าหน้า admin ได้ (เช็คด้วย cookie)

ตัวเว็บแอดมินเอง**ไม่ได้เก็บข้อมูลอะไรถาวรด้วยตัวเอง** — มันเป็นแค่ "ตัวกลาง" (proxy) ที่ส่งคำสั่งไปให้ n8n ทำงานจริงอีกที (เช่นตอนอัปโหลดไฟล์ หน้าเว็บจะยิง request มาที่ `/api/upload` ของเราเอง แล้วเราค่อยส่งต่อไปที่ n8n พร้อมแนบ API key ไว้ให้ ฝั่ง browser ของผู้ใช้จะไม่เห็น API key นี้เลย)

---

## 5. ศัพท์ที่ควรรู้ (สำหรับมือใหม่)

| ศัพท์ | อธิบายง่าย ๆ |
|---|---|
| **SSR** (Server-Side Rendering) | เซิร์ฟเวอร์ "render" หน้าเว็บเป็น HTML เสร็จก่อนส่งให้ browser (ต่างจาก SPA ที่ browser ต้องรัน JS เองก่อนเห็นอะไร) |
| **Composition API** | วิธีเขียน logic ใน Vue สมัยใหม่ ด้วย `<script setup>` + `ref()`/`computed()` (คล้าย React Hooks) |
| **`ref()`** | ตัวแปร state ที่ Vue คอยจับตาดูการเปลี่ยนแปลง (คล้าย `useState` ของ React) |
| **`computed()`** | ค่าที่คำนวณจาก `ref` อื่น แล้วอัปเดตอัตโนมัติเมื่อต้นทางเปลี่ยน (คล้าย `useMemo`) |
| **Nitro** | เอนจินฝั่ง server ที่ Nuxt ใช้ขับเคลื่อนโฟลเดอร์ `server/` ทั้งหมด |
| **`runtimeConfig`** | ที่เก็บค่าตัวแปรจาก `.env` ให้ฝั่ง server เรียกใช้แบบปลอดภัย (ไม่หลุดไปฝั่ง browser) |
| **Middleware** | โค้ดที่รันคั่นก่อนเข้าหน้าเว็บ/API จริง เช่น เช็ค login ก่อน |
| **Nitro/h3 event handler** | รูปแบบการเขียนไฟล์ใน `server/api/*.ts` ทุกไฟล์จะ export `defineEventHandler(...)` |

---

## 6. คำถามที่น่าจะถูกถาม (Q&A เตรียมไว้ล่วงหน้า)

**Q: ทำไมถึงย้ายจาก Next.js มาเป็น Nuxt?**
A: เป็นการตัดสินใจเปลี่ยนสแต็กของทีม (ย้ายทั้งระบบมาที่ Vue ecosystem) ไม่ใช่เรื่อง performance เป็นหลัก — Next.js กับ Nuxt ความสามารถใกล้เคียงกันมาก ต่างกันที่ภาษาที่ใช้เขียน UI (React vs Vue)

**Q: ของเก่า (Next.js) ยังใช้งานได้อยู่ไหม ต้องปิดทิ้งเลยไหม?**
A: โค้ดเดิมยังอยู่ครบไม่ได้ลบ แต่ระบบใหม่ (Nuxt) ทำงานแยกเป็นอิสระ ไม่ได้พึ่งพาโปรเจกต์ Next.js เดิมแล้ว ทั้ง UI และ API ถูกย้ายมาไว้ที่ Nuxt ทั้งหมด

**Q: ข้อมูลที่ sensitive เช่น password, API key เก็บไว้ที่ไหน ปลอดภัยแค่ไหน?**
A: เก็บไว้ในไฟล์ `.env` ที่ไม่ขึ้น git (อยู่ใน `.gitignore`) แล้วอ่านผ่าน `useRuntimeConfig()` ฝั่ง server เท่านั้น — ฝั่ง browser ของผู้ใช้ไม่มีทางเห็นค่าพวกนี้เลย เพราะทุก request ไป n8n ถูกยิงผ่าน `server/api/*` (หลังบ้าน) ก่อนเสมอ

**Q: ระบบ login ทำงานยังไง?**
A: ผู้ใช้กรอก username/password → ส่งไปที่ `/api/auth/login` → ถ้าถูกต้อง เซิร์ฟเวอร์จะสร้าง token แบบสุ่มพร้อมเซ็น HMAC (ป้องกันการปลอมแปลง) แล้วเก็บไว้ใน cookie ชนิด `httpOnly` (JavaScript ฝั่ง browser แก้ไขไม่ได้) จากนั้นทุกครั้งที่เข้าหน้า `/admin/*` จะมี middleware เช็คว่ามี cookie นี้อยู่ไหมก่อนปล่อยให้เข้า

**Q: ถ้า login ผิดรหัสหลายครั้งจะเกิดอะไรขึ้น?**
A: มีระบบ rate limit ง่าย ๆ ถ้าผิดครบ 5 ครั้งจาก IP เดียวกันภายใน 15 นาที จะถูกบล็อกชั่วคราว (ตอบกลับ HTTP 429)

**Q: เว็บแอดมินเก็บข้อมูลไฟล์/แชทไว้เองไหม มี database ไหม?**
A: ไม่มี database ของตัวเอง ทุกอย่าง (ไฟล์ PDF, ประวัติแชท, log) เก็บและประมวลผลที่ฝั่ง **n8n** ทั้งหมด เว็บนี้ทำหน้าที่แค่เป็นหน้าตา (UI) + ตัวกลางส่งต่อ request อย่างปลอดภัยเท่านั้น

**Q: ถ้าจะเพิ่มหน้าใหม่ ต้องทำยังไง?**
A: สร้างไฟล์ `.vue` ใหม่ในโฟลเดอร์ `app/pages/` เช่น สร้าง `app/pages/admin/settings.vue` ก็จะกลายเป็นหน้า `/admin/settings` ทันที ไม่ต้องไปตั้งค่า router เอง

**Q: ถ้าจะเพิ่ม API endpoint ใหม่ที่คุยกับ n8n ทำยังไง?**
A: สร้างไฟล์ใหม่ในโฟลเดอร์ `server/api/` ตามรูปแบบชื่อไฟล์ `<ชื่อ>.<method>.ts` เช่น `server/api/example.get.ts` จะกลายเป็น endpoint `GET /api/example` อัตโนมัติ

**Q: ทำไมบางไฟล์ API ชื่อซ้ำกันแต่ต่อท้ายด้วย `.get.ts` / `.post.ts`?**
A: Nuxt ใช้ชื่อไฟล์บอก HTTP method ที่ endpoint นั้นรองรับ เช่น `rag.get.ts` กับ `rag.post.ts` คือ endpoint เดียวกัน (`/api/rag`) แต่แยกตามว่าเป็นการ "อ่าน" (GET) หรือ "แก้ไข" (POST)

**Q: SEO กับความเร็วหน้าเว็บเป็นยังไง เทียบกับของเดิม?**
A: ใกล้เคียงกัน เพราะ Nuxt ก็ทำ SSR (render หน้าเว็บที่ server ก่อนส่งให้ browser) เหมือนที่ Next.js ทำ

**Q: Deploy ขึ้น production ทำยังไง?**
A: รันคำสั่ง `npm run build` จะได้โฟลเดอร์ `.output/` ที่พร้อมรัน แล้วสั่ง `node .output/server/index.mjs` บนเซิร์ฟเวอร์ได้เลย (หรือจะ deploy ขึ้น platform ที่รองรับ Node.js ก็ได้ เช่น Railway, Render, VPS ธรรมดา)

**Q: ต้องตั้งค่าอะไรก่อน deploy จริง?**
A: ต้องตั้งค่าตัวแปรใน `.env` ให้ครบ (ดูตัวอย่างได้จาก `.env.example`) โดยเฉพาะ `NUXT_SESSION_SECRET` ต้องเปลี่ยนเป็นค่าสุ่มที่ปลอดภัยจริง ๆ ไม่ใช้ค่า default

**Q: ทีมที่ไม่เคยเขียน Vue ต้องเรียนรู้อะไรเพิ่มบ้าง?**
A: หลัก ๆ คือ syntax ของ template (`v-if`, `v-for`, `@click` แทน `onClick`, `:class` แทน `className`) และวิธีจัดการ state ด้วย `ref()`/`computed()` แทน `useState()`/`useMemo()` — concept ความคิดเหมือนกับ React แค่สลับไวยากรณ์เท่านั้น
