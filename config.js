/**
 * ไฟล์การตั้งค่า (Configuration) สำหรับระบบตรวจจับวัตถุด้วย ONNX Model
 * รวบรวมค่าคงที่ต่างๆ ไว้ที่นี่เพื่อให้ง่ายต่อการปรับแต่งโดยไม่ต้องแก้โค้ดหลัก
 */
module.exports = {
    // 1. การตั้งค่าเซิร์ฟเวอร์
    // PORT: พอร์ตที่เซิร์ฟเวอร์จะเปิดใช้งาน (ค่าเริ่มต้นคือ 3000)
    PORT: process.env.PORT || 3000,

    // 2. การตั้งค่าโมเดล ONNX
    // MODEL_PATH: พาธที่เก็บไฟล์โมเดล .onnx
    MODEL_PATH: './best.onnx',
    
    // MODEL_WIDTH / MODEL_HEIGHT: ขนาดของรูปภาพที่โมเดลต้องการ (Input Size)
    // โดยปกติ YOLOv8/v10 จะใช้ 640x640 หากใช้ขนาดอื่นต้องปรับให้ตรงกับตอน Train โมเดล
    MODEL_WIDTH: 640,
    MODEL_HEIGHT: 640,

    // 3. เกณฑ์การตรวจจับ (Thresholds)
    // CONFIDENCE_THRESHOLD: ค่าความเชื่อมั่นขั้นต่ำ (0.0 - 1.0) 
    // หากโมเดลมั่นใจน้อยกว่าค่านี้ จะไม่แสดงผลลัพธ์ออกมา (ช่วยกรอง Noise)
    CONFIDENCE_THRESHOLD: 0.5,

    // IOU_THRESHOLD: ค่าจุดตัดต่อส่วนรวม (Intersection over Union) 
    // ใช้ในกระบวนการ NMS เพื่อลบกล่องที่ซ้อนทับกันมากเกินไป (ค่าที่เหมาะสมมักอยู่ระหว่าง 0.4 - 0.5)
    IOU_THRESHOLD: 0.45,

    // 4. รายชื่อ Class ทั้งหมดที่โมเดลรองรับ
    // ลำดับของชื่อต้องตรงกับ Label Index ที่อยู่ในไฟล์โมเดล
    CLASSES: [
        'PS4', 'Camera', 'Head Phone', 'Joy Game', 'Keyboard', 'Laptop', 'Light', 'Mic',
        'Mobile Phone', 'Monitor', 'Mouse', 'PC', 'Prop', 'Speaker', 'Tablet', 'Webcam'
    ],

    // 5. การแสดงผล UI บนรูปภาพ (Visual Settings)
    UI: {
        BOX_COLOR: '#00FF00',        // สีเส้นขอบของกล่องที่วาด (เขียวสะท้อนแสง)
        TEXT_COLOR: 'white',          // สีตัวอักษรของ Label
        TEXT_STROKE_COLOR: 'black',   // สีขอบตัวอักษรเพื่อให้มองเห็นชัดบนทุกพื้นหลัง
        FONT_FAMILY: 'Arial, sans-serif' // ฟอนต์ที่ใช้แสดงผล
    }
};

