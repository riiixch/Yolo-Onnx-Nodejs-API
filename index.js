const express = require('express');
const multer = require('multer');
const ort = require('onnxruntime-node');
const sharp = require('sharp');

const config = require('./config');

const app = express();

// ใช้ MemoryStorage เพื่อเก็บไฟล์รูปภาพที่อัปโหลดไว้ใน RAM (ทำงานเร็วกว่าเซฟลงดิสก์)
const upload = multer({ storage: multer.memoryStorage() });

let session;

// ฟังก์ชันโหลดโมเดลไว้ล่วงหน้า (เพื่อไม่ให้เสียเวลาโหลดใหม่ทุกครั้งที่ยิง API)
async function initModel() {
    try {
        console.log("กำลังโหลดโมเดล...");
        session = await ort.InferenceSession.create(config.MODEL_PATH);
        console.log("✅ โหลดโมเดลสำเร็จ พร้อมรับ Request!");
    } catch (error) {
        console.error("❌ โหลดโมเดลไม่สำเร็จ:", error);
    }
}
initModel();

// ฟังก์ชันคำนวณพื้นที่ซ้อนทับ (IoU)
function computeIoU(box1, box2) {
    const x1 = Math.max(box1[0], box2[0]);
    const y1 = Math.max(box1[1], box2[1]);
    const x2 = Math.min(box1[2], box2[2]);
    const y2 = Math.min(box1[3], box2[3]);

    const intersection = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
    const area1 = (box1[2] - box1[0]) * (box1[3] - box1[1]);
    const area2 = (box2[2] - box2[0]) * (box2[3] - box2[1]);

    return intersection / (area1 + area2 - intersection);
}

const cors = require('cors');
app.use(cors());

// ----------------------------------------------------
// API Endpoint: รับรูปภาพ -> ประมวลผล -> คืนค่ารูปภาพ
// ----------------------------------------------------
app.post('/api/detect-image', upload.single('image'), async (req, res) => {
    try {
        // เช็คว่ามีไฟล์แนบมาหรือไม่
        if (!req.file) {
            return res.status(400).json({ error: 'กรุณาแนบไฟล์รูปภาพมาในฟิลด์ "image"' });
        }

        const inputBuffer = req.file.buffer; // ข้อมูลรูปภาพต้นฉบับในหน่วยความจำ

        // 1. อ่านขนาดภาพต้นฉบับ
        const metadata = await sharp(inputBuffer).metadata();
        const origWidth = metadata.width;
        const origHeight = metadata.height;

        const modelWidth = config.MODEL_WIDTH;
        const modelHeight = config.MODEL_HEIGHT;
        const scaleX = origWidth / modelWidth;
        const scaleY = origHeight / modelHeight;

        // 2. เตรียมรูปภาพเข้าโมเดล
        const { data } = await sharp(inputBuffer)
            .resize(modelWidth, modelHeight, { fit: 'fill' })
            .removeAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });

        const float32Data = new Float32Array(3 * modelWidth * modelHeight);
        for (let i = 0; i < modelWidth * modelHeight; i++) {
            float32Data[i] = data[i * 3] / 255.0;
            float32Data[i + modelWidth * modelHeight] = data[i * 3 + 1] / 255.0;
            float32Data[i + 2 * modelWidth * modelHeight] = data[i * 3 + 2] / 255.0;
        }

        const tensor = new ort.Tensor('float32', float32Data, [1, 3, modelHeight, modelWidth]);

        // 3. รันโมเดล (Inference)
        const results = await session.run({ images: tensor });
        const output = results['output0'].data;

        const numClasses = config.CLASSES.length;
        const numAnchors = 8400;
        let boxes = [];

        // 4. ประมวลผลผลลัพธ์
        for (let i = 0; i < numAnchors; i++) {
            let maxClassScore = 0;
            let classId = -1;

            for (let c = 0; c < numClasses; c++) {
                const score = output[(4 + c) * numAnchors + i];
                if (score > maxClassScore) {
                    maxClassScore = score;
                    classId = c;
                }
            }

            if (maxClassScore > config.CONFIDENCE_THRESHOLD) {
                const cx = output[0 * numAnchors + i];
                const cy = output[1 * numAnchors + i];
                const w = output[2 * numAnchors + i];
                const h = output[3 * numAnchors + i];

                const x1 = (cx - w / 2) * scaleX;
                const y1 = (cy - h / 2) * scaleY;
                const x2 = (cx + w / 2) * scaleX;
                const y2 = (cy + h / 2) * scaleY;

                boxes.push({ box: [x1, y1, x2, y2], score: maxClassScore, classId: classId });
            }
        }

        // ทำ NMS
        boxes.sort((a, b) => b.score - a.score);
        const finalBoxes = [];
        while (boxes.length > 0) {
            const current = boxes.shift();
            finalBoxes.push(current);
            boxes = boxes.filter(b => computeIoU(current.box, b.box) < config.IOU_THRESHOLD);
        }

        // 5. วาดกล่องลงบนภาพ
        let svgElements = '';
        const fontSize = Math.max(16, Math.floor(origWidth * 0.02));
        const strokeWidth = Math.max(2, Math.floor(origWidth * 0.003));

        for (const item of finalBoxes) {
            const [x1, y1, x2, y2] = item.box;
            const boxWidth = Math.max(0, x2 - x1);
            const boxHeight = Math.max(0, y2 - y1);
            const label = `${config.CLASSES[item.classId] || 'Unknown'} ${(item.score * 100).toFixed(1)}%`;

            svgElements += `
                <rect x="${x1}" y="${y1}" width="${boxWidth}" height="${boxHeight}" 
                      fill="none" stroke="${config.UI.BOX_COLOR}" stroke-width="${strokeWidth}" rx="4"/>
                <text x="${x1}" y="${y1 > fontSize ? y1 - 5 : y1 + fontSize}" 
                      fill="${config.UI.TEXT_COLOR}" font-size="${fontSize}" font-family="${config.UI.FONT_FAMILY}" font-weight="bold"
                      stroke="${config.UI.TEXT_STROKE_COLOR}" stroke-width="1">${label}</text>
            `;
        }

        const svgString = `<svg width="${origWidth}" height="${origHeight}">${svgElements}</svg>`;

        // แปลงภาพที่มีกล่องวาดทับแล้วกลับเป็น Buffer
        const outputImageBuffer = await sharp(inputBuffer)
            .composite([{ input: Buffer.from(svgString), blend: 'over' }])
            .png() // ระบุให้ส่งออกเป็นฟอร์แมต PNG
            .toBuffer();

        // 6. ส่งรูปภาพกลับไปให้ Client
        res.set('Content-Type', 'image/png');      // กำหนด Header ให้บอกว่าเป็นไฟล์รูป
        res.send(outputImageBuffer);               // ส่ง Buffer รูปกลับไปเลย!

    } catch (error) {
        console.error("เกิดข้อผิดพลาดใน API:", error);
        res.status(500).json({ error: 'เกิดข้อผิดพลาดในการประมวลผลรูปภาพ' });
    }
});

// รันเซิร์ฟเวอร์
const PORT = config.PORT;
app.listen(PORT, () => {
    console.log(`🚀 Server is running on port ${PORT}`);
});