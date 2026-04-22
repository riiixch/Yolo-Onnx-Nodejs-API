# 🚀 YOLO Object Detection Web App

โปรเจกต์เว็บแอปพลิเคชันสำหรับตรวจจับวัตถุโดยใช้โมเดล **YOLO (You Only Look Once)** ผ่าน **ONNX Runtime** บน Node.js พร้อมหน้าจอใช้งานที่ทันสมัยและปรับแต่งง่าย

## 🌟 คุณสมบัติหลัก (Features)
- **Real-time Inference**: ประมวลผลรูปภาพด้วย AI อย่างรวดเร็วผ่าน ONNX Runtime
- **Modern UI**: หน้าเว็บดีไซน์สวยงาม รองรับการใช้งานทั้งคอมพิวเตอร์และมือถือ
- **Easy Configuration**: แยกการตั้งค่าทั้งหมดไว้ใน `config.js` แก้ไขง่ายไม่ต้องรื้อโค้ด
- **High Quality Output**: วาดกล่อง Bounding Box และระบุชื่อวัตถุพร้อมค่าความมั่นใจ (%) ลงบนรูปภาพโดยตรง
- **Memory Efficient**: ใช้ Memory Storage ในการจัดการรูปภาพเพื่อความรวดเร็ว

## 🛠 เทคโนโลยีที่ใช้ (Tech Stack)
- **Backend**: [Node.js](https://nodejs.org/) & [Express](https://expressjs.com/)
- **AI Engine**: [ONNX Runtime Node.js](https://onnxruntime.ai/)
- **Image Processing**: [Sharp](https://sharp.pixelplumbing.com/)
- **Frontend**: HTML5, CSS (Bootstrap 5), JavaScript (jQuery)

## 📦 การติดตั้ง (Installation)

1. **ติดตั้ง Dependencies**:
   ```bash
   npm install
   ```

2. **เตรียมโมเดล**:
   - นำไฟล์โมเดล `.onnx` (เช่น `best.onnx`) มาวางไว้ในโฟลเดอร์หลักของโปรเจกต์

3. **รันเซิร์ฟเวอร์**:
   ```bash
   node index.js
   ```
   จากนั้นเข้าใช้งานผ่านเบราว์เซอร์ที่ `http://localhost:3000`

## ⚙️ การตั้งค่า (Configuration)
คุณสามารถปรับแต่งการทำงานได้ที่ไฟล์ `config.js`:

```javascript
module.exports = {
    PORT: 3000,                  // พอร์ตของเซิร์ฟเวอร์
    MODEL_PATH: './best.onnx',    // ชื่อไฟล์โมเดล
    CONFIDENCE_THRESHOLD: 0.5,    // ค่าความเชื่อมั่นขั้นต่ำ (0.0 - 1.0)
    CLASSES: [ ... ],             // รายชื่อคลาสที่ AI ตรวจจับได้
    UI: {
        BOX_COLOR: '#00FF00',     // สีของกล่องตรวจจับ
        TEXT_COLOR: 'white'       // สีของข้อความ
    }
};
```

## 📂 โครงสร้างไฟล์ (Project Structure)
- `index.js`: ไฟล์หลักของเซิร์ฟเวอร์ (API & AI Logic)
- `config.js`: ไฟล์รวมการตั้งค่าทั้งหมด
- `index.html`: หน้าจอใช้งานหลัก (Frontend)
- `best.onnx`: ไฟล์โมเดล AI (คุณต้องเตรียมเอง)

## 🔄 ขั้นตอนการทำงาน
1. ผู้ใช้อัปโหลดรูปภาพผ่านหน้าเว็บ
2. ระบบปรับขนาดภาพและแปลงเป็น Tensor เพื่อส่งให้โมเดลรัน
3. AI วิเคราะห์หาพิกัดและชนิดของวัตถุ
4. ระบบวาดกล่อง Bounding Box ทับบนรูปภาพต้นฉบับ
5. ส่งรูปภาพผลลัพธ์กลับไปแสดงผลและให้ผู้ใช้ดาวน์โหลด

---
พัฒนาด้วย ❤️ โดย AI Coding Assistant
