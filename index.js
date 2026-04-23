const express = require('express');
const multer = require('multer');
const ort = require('onnxruntime-node');
const sharp = require('sharp');
const cors = require('cors');

const config = require('./config');

const app = express();
app.use(cors());

/**
 * 1. การจัดการไฟล์ที่อัปโหลด
 * ใช้ MemoryStorage เพื่อเก็บไฟล์รูปภาพไว้ใน RAM ชั่วคราว (Buffer) 
 * เพื่อความรวดเร็วในการประมวลผลโดยไม่ต้องเขียนลง Hard Drive
 */
const upload = multer({ storage: multer.memoryStorage() });

let session;

/**
 * 2. ฟังก์ชันโหลดโมเดล (Initialization)
 * โหลดโมเดล .onnx เข้าไปใน Memory ตั้งแต่เริ่มรันโปรแกรม
 * เพื่อให้พร้อมประมวลผลทันทีที่ได้รับ Request และไม่ต้องโหลดใหม่ทุกครั้ง
 */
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

/**
 * 3. ฟังก์ชันคำนวณ IoU (Intersection over Union)
 * ใช้สำหรับเปรียบเทียบพื้นที่ทับซ้อนของกล่อง 2 ใบ 
 * ผลลัพธ์ 0.0 (ไม่ทับกันเลย) ถึง 1.0 (ทับกันสนิท)
 * ใช้ในกระบวนการ Non-Maximum Suppression (NMS) เพื่อลดกล่องที่ซ้อนกัน
 */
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

/**
 * 4. API Endpoint สำหรับตรวจจับวัตถุ
 * รับรูปภาพผ่านฟิลด์ "image" ด้วย Method POST
 */
app.post('/api/detect-image', upload.single('image'), async (req, res) => {
    try {
        // ตรวจสอบว่ามีไฟล์แนบมาหรือไม่
        if (!req.file) {
            return res.status(400).json({ error: 'กรุณาแนบไฟล์รูปภาพมาในฟิลด์ "image"' });
        }

        const inputBuffer = req.file.buffer;

        // --- ขั้นตอนที่ 1: เตรียมข้อมูลรูปภาพ ---
        // อ่านขนาดรูปภาพต้นฉบับเพื่อใช้คำนวณอัตราส่วน (Scaling) ในภายหลัง
        const metadata = await sharp(inputBuffer).metadata();
        const origWidth = metadata.width;
        const origHeight = metadata.height;

        const modelWidth = config.MODEL_WIDTH;
        const modelHeight = config.MODEL_HEIGHT;
        const scaleX = origWidth / modelWidth;
        const scaleY = origHeight / modelHeight;

        // ปรับขนาดภาพให้เท่ากับที่โมเดลต้องการ (เช่น 640x640), ลบ Alpha channel, และดึงข้อมูลดิบ (RGB)
        const { data } = await sharp(inputBuffer)
            .resize(modelWidth, modelHeight, { fit: 'fill' })
            .removeAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });

        // Normalization: แปลงค่าสีจาก 0-255 เป็น 0.0-1.0 และจัดเรียงเป็นแบบ [1, 3, H, W] (CHW format)
        const float32Data = new Float32Array(3 * modelWidth * modelHeight);
        for (let i = 0; i < modelWidth * modelHeight; i++) {
            float32Data[i] = data[i * 3] / 255.0;                         // R
            float32Data[i + modelWidth * modelHeight] = data[i * 3 + 1] / 255.0;     // G
            float32Data[i + 2 * modelWidth * modelHeight] = data[i * 3 + 2] / 255.0; // B
        }

        // สร้าง Tensor สำหรับป้อนเข้าโมเดล
        const tensor = new ort.Tensor('float32', float32Data, [1, 3, modelHeight, modelWidth]);

        // --- ขั้นตอนที่ 2: รันโมเดล (Inference) ---
        const results = await session.run({ images: tensor });
        const output = results['output0'].data; // ข้อมูลดิบจากโมเดล (Bounding boxes + Class Scores)

        const numClasses = config.CLASSES.length;
        const numAnchors = 8400; // จำนวนกล่องที่เป็นไปได้ทั้งหมดที่ YOLOv8 ส่งออกมา
        let boxes = [];

        // --- ขั้นตอนที่ 3: กรองผลลัพธ์เบื้องต้น ---
        for (let i = 0; i < numAnchors; i++) {
            let maxClassScore = 0;
            let classId = -1;

            // ค้นหา Class ที่มีคะแนนสูงสุดสำหรับกล่องที่ i
            for (let c = 0; c < numClasses; c++) {
                const score = output[(4 + c) * numAnchors + i];
                if (score > maxClassScore) {
                    maxClassScore = score;
                    classId = c;
                }
            }

            // ถ้าคะแนนสูงกว่าเกณฑ์ที่ตั้งไว้ ให้บันทึกตำแหน่งกล่อง
            if (maxClassScore > config.CONFIDENCE_THRESHOLD) {
                const cx = output[0 * numAnchors + i]; // Center X
                const cy = output[1 * numAnchors + i]; // Center Y
                const w = output[2 * numAnchors + i];  // Width
                const h = output[3 * numAnchors + i];  // Height

                // แปลงพิกัดจากขนาดโมเดล (640) กลับไปเป็นขนาดภาพต้นฉบับ
                const x1 = (cx - w / 2) * scaleX;
                const y1 = (cy - h / 2) * scaleY;
                const x2 = (cx + w / 2) * scaleX;
                const y2 = (cy + h / 2) * scaleY;

                boxes.push({ box: [x1, y1, x2, y2], score: maxClassScore, classId: classId });
            }
        }

        // --- ขั้นตอนที่ 4: Non-Maximum Suppression (NMS) ---
        // เรียงลำดับกล่องตามคะแนนจากมากไปน้อย และตัดกล่องที่ซ้อนกันมากเกินไปทิ้ง
        boxes.sort((a, b) => b.score - a.score);
        const finalBoxes = [];
        while (boxes.length > 0) {
            const current = boxes.shift();
            finalBoxes.push(current);
            // กรองเอากล่องที่มีค่า IoU สูง (ทับซ้อนกันมาก) ออกไป
            boxes = boxes.filter(b => computeIoU(current.box, b.box) < config.IOU_THRESHOLD);
        }

        // --- ขั้นตอนที่ 5: การวาดกราฟิกทับลงบนภาพ (Visualizing) ---
        let svgElements = '';
        const fontSize = Math.max(16, Math.floor(origWidth * 0.02)); // ขนาดฟอนต์แปรผันตามขนาดภาพ
        const strokeWidth = Math.max(2, Math.floor(origWidth * 0.003));

        for (const item of finalBoxes) {
            const [x1, y1, x2, y2] = item.box;
            const boxWidth = Math.max(0, x2 - x1);
            const boxHeight = Math.max(0, y2 - y1);
            const label = `${config.CLASSES[item.classId] || 'Unknown'} ${(item.score * 100).toFixed(1)}%`;

            // สร้าง SVG Rectangle และ Text สำหรับแต่ละการตรวจจับ
            svgElements += `
                <rect x="${x1}" y="${y1}" width="${boxWidth}" height="${boxHeight}" 
                      fill="none" stroke="${config.UI.BOX_COLOR}" stroke-width="${strokeWidth}" rx="4"/>
                <text x="${x1}" y="${y1 > fontSize ? y1 - 5 : y1 + fontSize}" 
                      fill="${config.UI.TEXT_COLOR}" font-size="${fontSize}" font-family="${config.UI.FONT_FAMILY}" font-weight="bold"
                      stroke="${config.UI.TEXT_STROKE_COLOR}" stroke-width="1">${label}</text>
            `;
        }

        // รวม SVG Elements เข้าด้วยกัน
        const svgString = `<svg width="${origWidth}" height="${origHeight}">${svgElements}</svg>`;

        // นำ SVG มาวางทับ (Composite) ลงบนรูปภาพต้นฉบับด้วย Sharp
        const outputImageBuffer = await sharp(inputBuffer)
            .composite([{ input: Buffer.from(svgString), blend: 'over' }])
            .png()
            .toBuffer();

        // --- ขั้นตอนที่ 6: ส่งผลลัพธ์กลับ ---
        res.set('Content-Type', 'image/png'); // กำหนดประเภทไฟล์ส่งออกเป็น PNG
        res.send(outputImageBuffer);         // ส่ง Buffer รูปภาพกลับไปยัง Client

    } catch (error) {
        console.error("เกิดข้อผิดพลาดใน API:", error);
        res.status(500).json({ error: 'เกิดข้อผิดพลาดในการประมวลผลรูปภาพ' });
    }
});

// รันเซิร์ฟเวอร์ตามพอร์ตที่กำหนดใน config
const PORT = config.PORT;
app.listen(PORT, () => {
    console.log(`🚀 Server is running on port ${PORT}`);
});