# Mini Shop 2027 (`Mnishop2027`) — คู่มือภาพรวมและกฎกลางของโปรเจกต์

เอกสารนี้เป็น **ความจำกลาง (Single Source of Truth)** ของโปรเจกต์ Mini Shop 2027 เพื่อให้การทำงานแบบแยกหลายแชต (Admin / Merchant / Rider / Customer) หรือเปิดต่อใน Google AI Studio มีความเข้าใจตรงกัน 100% โดยไม่สับสนและไม่แก้ไขกระทบส่วนอื่น

---

## 1. ข้อมูลระบบหลัก (Repository & Deployment)
- **GitHub Repository หลัก (ใช้งานตัวเดียว)**: `phonethipkhommavong-lab/Mnishop2027` (Branch: `main`)
- **Vercel Project**: `phonethip47/minishop2026new` (Deploy อัตโนมัติทุกครั้งที่ Push ขึ้น `main`)
- **โดเมนหลักปัจจุบัน**: `https://www.minishoplaos.net`
- **ฐานข้อมูลและระบบเรียลไทม์**: Firebase Auth + Cloud Firestore (`minishop-real-project`), Express API (`server.ts` / `api/index.ts`), SSE Real-time Sync, RFC 8291/8292 Web Push, Gmail Webhook + One-Click Approval
- **Tech Stack**: Vite 8 + React 19 + TypeScript + Tailwind CSS v4 + Node.js ESM

> **หมายเหตุ**: Repo เก่า `phonethipkhommavong87-afk/MiniShop2026new` ถูกถอดออกแล้ว ห้ามใช้งานหรืออ้างอิงอีก

---

## 2. แผนสถาปัตยกรรม 4 เว็บไซต์ (1 Repo ➔ 4 Subdomain เชื่อม Real-time 100%)

| ลำดับ | พอร์ทัล / ลิงก์ | บทบาทผู้ใช้ | หน้าที่หลัก |
| :---: | :--- | :--- | :--- |
| 1 | `www.minishoplaos.net` | **ลูกค้า (`customer`)** | ซื้อสินค้า, ตะกร้า, ชำระเงิน, ติดตามออเดอร์, รีวิว, แชท, โปรไฟล์ (ซ่อนทางเข้าหลังบ้านเมื่อแยกเสร็จ) |
| 2 | `admin.minishoplaos.net` *(หรือ `/admin`)* | **แอดมิน (`super_admin` / `admin`)** | อนุมัติชำระเงิน/ร้านค้า/KYC/คำขอแก้ไข (ซิงก์ Gmail 2 ทาง), การเงิน, จัดการสิทธิ์และไรเดอร์, ยกเลิก/คืนเงิน |
| 3 | `shop.minishoplaos.net` | **ร้านค้า (`shop_owner`)** | จัดการสินค้า/ค่าจัดส่งเฉพาะสินค้า, แบนเนอร์/โฆษณา, คำขอแก้ไขข้อมูลร้าน, แพ็คสินค้า + รูปแพ็ค, ดูประวัติแชท |
| 4 | `rider.minishoplaos.net` | **ไรเดอร์ (`rider`)** | หน้าจอมือถือ (Mobile-First): รับงานจัดส่ง, ดูที่อยู่/สาขา/เบอร์โทรลูกค้า, ถ่ายรูปหลักฐานสด 1 รูป, กดจัดส่งสำเร็จ |

---

## 3. กฎการทำงานแบบแยกหลายแชต (Multi-Chat Scope Isolation)

1. **โฟกัสเฉพาะส่วนที่สั่งในแชตนั้น (Scope Isolation)**:
   - **แชต Admin**: แก้ไขเฉพาะไฟล์ฝั่งแอดมิน (`AdminBackendSection.tsx`, `src/components/admin/*`, หน้า Login/Manifest ของ Admin และ API เฉพาะแอดมิน) — ห้ามแตะ UI ฝั่งลูกค้า, ร้านค้า หรือไรเดอร์โดยไม่จำเป็น
   - **แชต Merchant (ร้านค้า)**: แก้ไขเฉพาะส่วนของร้านค้า/เจ้าของร้าน (`shop_owner`)
   - **แชต Rider**: แก้ไขเฉพาะระบบไรเดอร์ (`rider`) และหน้าจอจัดส่ง
   - **แชต Customer**: แก้ไขเฉพาะหน้าร้านฝั่งลูกค้า
2. **การเชื่อมโยงข้ามส่วน (Cross-Portal Linking)**:
   - หากผู้ใช้สั่งให้เชื่อมโยงหรือดึงระบบจากอีกหน้ามาใช้ (เช่น *"ทำระบบ OTP หน้านี้ให้เหมือนหน้าลูกค้า"* หรือ *"เชื่อมรูปหลักฐานจากหน้า Rider มาแสดงที่ Admin/Customer"*) ให้ **อ่านโค้ดจริงของไฟล์ต้นทางใน Repo นี้โดยตรง** แล้วเชื่อมหรือแชร์ฟังก์ชัน/คอมโพเนนต์ร่วมกันอย่างปลอดภัยโดยไม่กระทบส่วนเดิม
3. **วินัยการซิงก์ระหว่างแชต**:
   - ควรสั่งแก้ไขโค้ด **ทีละแชต** (รอให้แชตนั้นทดสอบ + Push ขึ้น `main` เสร็จก่อนค่อยสั่งต่อในอีกแชต) เพื่อป้องกันไฟล์ชนกัน

---

## 4. กฎมาตรฐานถาวรของโปรเจกต์ (ห้ามละเมิดทุกแชต)

1. **กฎโลโก้และไอคอน (ใช้ตลอดไป)**:
   - โลโก้/ไอคอนทุกจุดที่เพิ่มหรือแก้ไขต้องเป็น **พื้นหลังโปร่งใส (Transparent PNG)** เสมอ ไม่มีขอบพื้นหลังสีทึบติดมา และต้องปรับกรอบ/สีให้คมชัดทั้ง **โหมดสว่าง (Light Mode)** และ **โหมดมืด (Dark Mode)**
   - ห้ามครอบโลโก้ Mini Shop 2027 (`public/assets/clean/minishop_logo_2027.png`) ด้วย `rounded-full` / `overflow-hidden` จนตัดเลข `2027`
2. **กฎสถานะออเดอร์และหลักฐานการจัดส่ง**:
   - เปลี่ยนสถานะแบบ **เดินหน้าทางเดียว** (`อนุมัติชำระเงิน ➔ กำลังแพ็ค ➔ กำลังจัดส่ง ➔ จัดส่งสำเร็จ`) ผ่าน `src/utils/orderStageRules.ts` ห้ามกดย้อนกลับสำหรับร้านค้า/ไรเดอร์
   - **ห้ามแสดงปุ่ม "ได้รับสินค้าแล้ว" ฝั่งลูกค้า** เมื่อสถานะเป็น `กำลังจัดส่ง` (สิทธิ์กดยืนยันเป็นของ แอดมิน / ร้านค้า / ไรเดอร์ เท่านั้น)
   - ก่อนเปลี่ยนสถานะเป็น `จัดส่งสำเร็จ` ต้อง **บังคับเปิดกล้องถ่ายรูปหลักฐานสด 1 รูปเท่านั้น** (`LiveCameraCaptureModal.tsx`) พร้อมหน้าต่างยืนยัน `ใช้รูปนี้ / ถ่ายใหม่` และล็อกห้ามแก้ไขหลังส่งสำเร็จ โดยลูกค้าสามารถกดดูรูปหลักฐานนี้ได้ในประวัติการสั่งซื้อ
   - **เฉพาะแอดมินเท่านั้น** ที่ยกเลิกออเดอร์ย้อนหลังได้ (เลือกว่าคืนเงินเข้ายอดสะสมหรือไม่ — คืนเฉพาะ **ค่าสินค้า** ไม่รวมค่าบริการระบบและค่าจัดส่ง — พร้อมกรอกเหตุผลและยืนยันรหัสผ่าน) และสามารถสลับจาก `ยกเลิก` กลับเป็น `จัดส่งสำเร็จ` (หักยอดค่าสินค้ากลับจากยอดสะสมลูกค้าคืนร้านค้า/แอดมินอัตโนมัติ)
3. **กฎถ่ายรูปสดสำหรับเอกสารลูกค้า**:
   - หน้ายืนยันตัวตน KYC (`KycVerificationView.tsx`) และหน้าสมัครร้านค้า/ร้านเติมเกม (`ShopRegistrationModal.tsx`) ฝั่งลูกค้า **บังคับเปิดกล้องถ่ายรูปสดเท่านั้น** ยกเว้นช่อง **โลโก้ร้านค้า** และระบบจัดการฝั่ง **แอดมิน** ที่อัปโหลดไฟล์จากเครื่องได้ตามปกติ
4. **กฎการแจ้งเตือนและเสียง (Real-Time + Single-Fire Deduplication + Smart Foreground/Background Split)**:
   - **แบ่งการแจ้งเตือนตามสถานะหน้าจออย่างแม่นยำ (ทุกแชตและทั้ง 4 เว็บไซต์: Customer / Admin / Shop / Rider)**:
     - **ขณะผู้ใช้อยู่ในหน้าเว็บ/แอป (Foreground — `document.visibilityState === 'visible'`)**: แสดง **กล่องแจ้งเตือนภายในหน้าเว็บ (`topNotificationBannerNode`) เท่านั้น** — **ห้าม** ยิงแจ้งเตือน OS ขึ้นแถบแจ้งเตือนมือถือซ้อนขึ้นมา (`server.ts` กรองออกด้วย `/api/push/presence`, `public/service-worker.js` เช็ก `clients.matchAll` ตามพอร์ทัล, และ `showLocalDeviceNotification` บล็อกเมื่อหน้าจอเปิดอยู่)
     - **เมื่อผู้ใช้พับหน้าจอ / สลับแอป / ล็อกจอ / ปัดแอปปิด (Background / Closed)**: ส่ง **OS Phone Web Push Notification** ขึ้นหน้าจอมือถือ/หน้าจอล็อกทันที (`sendBeacon('/api/push/presence', { visible: false })` + heartbeat หมดอายุ 28 วินาทีเมื่อถูกปัดปิด) และไม่สะสมกล่อง Pop-up ซ้ำซ้อนเมื่อกลับมาเปิดเว็บ
   - การแจ้งเตือนทุกเหตุการณ์ต้องเด้ง **เพียง 1 ครั้งไม่ซ้ำ** (`src/utils/notificationDedup.ts`, cooldown 1.5 วินาทีใน `src/utils/iphoneSound.ts`, และ `renotify: false` ใน `public/service-worker.js`)
   - **ฝั่งลูกค้า**: **ห้ามแสดง Pop-up / แถบแจ้งเตือนตอนเปิดหน้า QR Code รอชำระเงิน**; แจ้งเตือนลูกค้าแบบ Real-time เฉพาะเมื่อแอดมินกดดำเนินการแล้วเท่านั้น (`ยืนยันได้รับยอดเงินแล้ว`, `กำลังจัดส่ง`, `จัดส่งสำเร็จ`, `ยกเลิก`, `ปฏิเสธการโอน`) และทุกแชตที่ทักเข้ามา
   - **ฝั่งแอดมิน**: เชื่อมต่อแบบ Real-time (`Firestore onSnapshot` + SSE + 2s sync) และแจ้งเตือนในแอปแอดมิน **เฉพาะ 2 กรณีเท่านั้น**: (1) ลูกค้าเปิดหน้า QR Code รอชำระเงิน, (2) ลูกค้าส่งฟอร์มสมัครไรเดอร์ / ร้านค้า / ร้านเติมเกม / ยืนยันตัวตน KYC; **ห้ามเด้ง Pop-up/Toast แจ้งเตือนซ้ำในหน้าแอดมินตอนแอดมินกดเปลี่ยนสถานะงานเอง**
   - **แชตฝั่งร้านค้า**: เจ้าของร้านค้า (`shop_owner`) ไม่ต้องส่งแจ้งเตือนรบกวน (เปิดดูประวัติแชตได้ตามปกติ)
5. **กฎแยกสิทธิ์การส่งอีเมล (Gmail)**:
   - **ปิดการส่งอีเมล (Gmail) เข้าหาแอดมินทั้งหมด 100%** (ทั้งตอนมีออเดอร์เข้า ตอนเปิด QR หรือตอนมีคนสมัคร) — แอดมินใช้การแจ้งเตือนแบบ Real-time ภายในแอป/หน้าเว็บแอดมินเท่านั้น
   - **คงการส่งอีเมล (Gmail) แจ้งผลให้ลูกค้าไว้ตามเดิม**: เมื่อแอดมินกดอนุมัติคำขอสมัคร (ไรเดอร์ / ร้านค้า / ร้านเติมเกม / ยืนยันตัวตน KYC) ให้ส่งผลไปที่ Gmail ของลูกค้า พร้อมแจ้งเตือนในแอป/มือถือและแชตตามปกติ
6. **ยอดขายและรีวิวจริงเท่านั้น**:
   - ห้ามใส่ตัวเลขยอดขายสมมติหรือรีวิวตัวอย่าง (`src/utils/realShopMetrics.ts`)
   - ลูกค้ารีวิวได้รายการละ 1 ครั้งแล้วล็อกเป็น `รีวิวสำเร็จแล้ว` และมีเพียง **แอดมิน** เท่านั้นที่ดู/ลบรีวิวได้ (`AdminReviewsTab.tsx`)
7. **ป้องกันกดบันทึกซ้ำซ้อน**:
   - ปุ่มบันทึก/ยืนยันทุกหน้าต้องเปลี่ยนเป็น Disabled (สีเทา) ทันทีหลังบันทึกสำเร็จ และกลับมาเปิดใช้งานได้เมื่อมีการแก้ไขข้อมูลใหม่เท่านั้น
8. **ที่อยู่จัดส่ง, ค่าจัดส่งเฉพาะสินค้า, ค้นหา และแบนเนอร์**:
   - ฟอร์มที่อยู่จัดส่ง (`ShippingLocationSelector.tsx`): เลือกขนส่ง ➔ พิมพ์ค้นหาแขวง (Autocomplete) ➔ พิมพ์ค้นหาเมืองที่มีสาขาขนส่งนั้น ➔ ช่องพิมพ์ชื่อสาขาเอง (Text Input) และบันทึกแล้วเด้งกลับหน้าชำระเงินทันที
   - สินค้าแต่ละชิ้นกำหนด **ค่าจัดส่งเฉพาะสินค้า** ได้และแสดงชัดเจนหน้าสินค้า
   - ซ่อนแถบประเภทสินค้าออกจากหน้าหลัก แต่ใช้ ชื่อสินค้า + ประเภทสินค้า + ชื่อร้านค้า ในการค้นหา
   - แบนเนอร์ร้านต้องคมชัด Full HD (1700×400+) และต้องมีแบนเนอร์ก่อนจึงสร้างโฆษณาได้; การแก้ข้อมูลสำคัญของร้าน (ชื่อร้าน, เบอร์, โลโก้, แบนเนอร์, ปิดร้าน) ต้องส่งคำขออนุมัติแอดมินพร้อมไอคอนนาฬิการอตรวจสอบ
9. **แอนิเมชันเปิดเว็บและรีเฟรช**:
   - เปิดเว็บครั้งแรก (`index.html`): แอนิเมชันเวกเตอร์ 3 วินาทีแบบ GPU 60fps ไม่มีข้อความ "กำลังดาวน์โหลด" หรือ `%`
   - รีเฟรชหน้า (`MiniShopPreloader.tsx`): คงแอนิเมชันเมล็ดน้ำสีน้ำเงินหมุนวนแบบเดิมไว้
10. **ระบบ OTP**:
    - ใช้งานได้ทั้งสมัครสมาชิกใหม่ (`register`) และลืมรหัสผ่าน (`forgot_password`) ผ่าน stateless signed token ใน `server.ts` พร้อมส่ง Web Push + ปุ่มกรอกอัตโนมัติใน `AuthGateModal.tsx`
11. **ล็อกไม่ให้หน้าเว็บซูมเหมือนแอปแท้ (ทุกพอร์ทัลและทุกแชต — ยกเว้นตอนกดดูรูปสินค้า)**:
    - คง `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover" />` และสคริปต์บล็อก `gesturestart`/`gesturechange`/`touchmove` (2 นิ้ว) + `Ctrl/Cmd` zoom ใน `index.html` ไว้เสมอ
    - คง `touch-action: pan-x pan-y` และกฎ `@media (hover: none) and (pointer: coarse)` ที่บังคับ `input/textarea/select` มี `font-size: max(16px, 1em) !important` ใน `src/index.css` เพื่อป้องกัน iOS Safari ซูมหน้าเว็บอัตโนมัติตอนกดพิมพ์
    - **ข้อยกเว้นเดียว**: การดู/ซูมรูปภาพสินค้าและหลักฐานใน `ImageLightboxModal.tsx` (`data-allow-image-zoom="true"`) ให้ยังคงซูมเข้า-ออกเฉพาะรูปภาพได้ตามปกติ
12. **กฎแอนิเมชันลื่นไหล 60fps GPU-Only (ทุกเว็บไซต์ทั้ง 4 พอร์ทัลและทุกแชต)**:
    - ทุกแอนิเมชันที่เพิ่มหรือผู้ใช้ส่ง/อัปโหลดเข้ามา **ต้องแอนิเมตเฉพาะ `transform` (`translate3d` / `scale3d` / `rotate`) และ `opacity` เท่านั้น** — ห้ามแอนิเมต `width`, `height`, `top`, `left`, `margin`, `padding`, `box-shadow`, หรือ `filter: blur()` / `filter: drop-shadow()` ระหว่างกำลังเคลื่อนไหว
    - ห้ามใส่ `filter: drop-shadow(...)` บน `<svg>` หรือรูปภาพที่กำลังหมุน/ขยาย (ให้ใช้ `radial-gradient` แทน) และใช้ `radial-gradient` แทน `blur-3xl` ขนาดใหญ่ในพื้นหลัง
    - ใช้ `backface-visibility: hidden`, `contain: strict/layout`, idle-sleeping `requestAnimationFrame` (หยุดอัตโนมัติเมื่อจบและหยุดเมื่อแท็บถูกซ่อนผ่าน `html.ms-tab-hidden`) และคงกฎปิด `backdrop-blur-*` หนักบนมือถือใน `src/index.css` เพื่อให้ลื่นไหล 60fps ตลอดเวลาทั้งมือถือและคอมพิวเตอร์

---

## 5. ข้อควรระวังทางเทคนิค (Critical Guardrails)
- **Vercel Node ESM (`server.ts`)**: `package.json` ใช้ `"type": "module"` และ `api/index.ts` import `../server.js` ➔ **ห้าม** เพิ่ม relative `.ts` import ใน `server.ts` เด็ดขาด ให้คงโค้ดใน `server.ts` แบบ self-contained เพื่อไม่ให้ Vercel เกิด `FUNCTION_INVOCATION_FAILED`
- **Google AI Studio Sandbox**: ห้ามเขียนทับ `window.fetch` โดยไม่ตรวจ `Object.getOwnPropertyDescriptor(window, 'fetch')` + `try/catch` (`src/services/errorRecoveryService.ts`)
- **การติดตั้งแพ็กเกจ**: ใช้ `npm install --legacy-peer-deps`
- **คำสั่งตรวจสอบก่อน Push ทุกครั้ง**:
  ```bash
  npm run lint && npm run build
  VERCEL=1 npx tsx -e "import app from './api/index.ts'; console.log('ok', typeof app);"
  ```

---

## 6. แผนผังไฟล์สำคัญตามขอบเขตงาน (File Map)

### แกนกลาง (Core & Backend)
- `src/App.tsx` — Root state, views, SSE & Firestore sync
- `server.ts` & `api/index.ts` — Express APIs, Auth cookies, OTP, Web Push, Gmail `/api/admin/email-action`
- `src/types/shop.ts` — TypeScript types (`AdminRole`, `Order`, `Product`, `Store`, etc.)
- `vercel.json`, `index.html`, `public/manifest.json`, `public/service-worker.js`

### บริการและยูทิลิตีกลาง (`src/services/` & `src/utils/`)
- `firebaseConfig.ts`, `firebaseDb.ts`, `firebaseAuth.ts`, `adminAuthService.ts`, `accountSyncService.ts`, `realtimeSyncService.ts`, `webPushService.ts`, `gmailWebhookService.ts`, `supportChatService.ts`, `errorRecoveryService.ts`
- `orderStageRules.ts`, `notificationDedup.ts`, `iphoneSound.ts`, `logoTransparency.ts`, `realShopMetrics.ts`, `safeData.ts`, `safeImage.ts`, `storeChatStorage.ts`

### ฝั่งแอดมินและร้านค้า (`src/components/admin/` & Backend UI)
- `src/components/AdminBackendSection.tsx`, `AdminLoginModal.tsx`, `AdminEmailApprovalModal.tsx`
- `AdminOrderLookupTab.tsx`, `AdminPaymentsTab.tsx`, `AdminStoreManagerTab.tsx`, `AdminShopApplicationsTab.tsx`, `AdminRolesManagerTab.tsx`, `AdminCustomersTab.tsx`, `AdminChatCenterTab.tsx`, `AdminReviewsTab.tsx`, `AdminAdsManagerTab.tsx`, `AdminVouchersTab.tsx`, `AdminGameTopUpTab.tsx`, `AdminCancelOrderModal.tsx`, `AdminPasswordConfirmModal.tsx`

### ฝั่งลูกค้าและคอมโพเนนต์ร่วม
- `AuthGateModal.tsx`, `CustomerProfileSection.tsx`, `CartCheckoutDrawer.tsx`, `CartOrderStatusPanels.tsx`, `OrderTrackingView.tsx`, `ShippingLocationSelector.tsx`, `ShopRegistrationModal.tsx`, `KycVerificationView.tsx`, `LiveCameraCaptureModal.tsx`, `CustomerChatInboxView.tsx`, `StoreChatModal.tsx`, `MiniShopPreloader.tsx`, `FloatingBottomNav.tsx`
