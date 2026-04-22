module.exports = {
    // เซิร์ฟเวอร์
    PORT: process.env.PORT || 3000,

    // การตั้งค่าโมเดล ONNX
    MODEL_PATH: './best.onnx',
    MODEL_WIDTH: 640,
    MODEL_HEIGHT: 640,

    // เกณฑ์การตรวจจับ (Thresholds)
    CONFIDENCE_THRESHOLD: 0.5,
    IOU_THRESHOLD: 0.45,

    // รายชื่อ Class ทั้งหมดที่โมเดลรองรับ
    CLASSES: [
        'PS4', 'Camera', 'Head Phone', 'Joy Game', 'Keyboard', 'Laptop', 'Light', 'Mic',
        'Mobile Phone', 'Monitor', 'Mouse', 'PC', 'Prop', 'Speaker', 'Tablet', 'Webcam'
    ],

    // การแสดงผล (Visual Settings)
    UI: {
        BOX_COLOR: '#00FF00',      // สีของกล่อง (Green)
        TEXT_COLOR: 'white',        // สีของข้อความ
        TEXT_STROKE_COLOR: 'black', // สีขอบข้อความ
        FONT_FAMILY: 'Arial, sans-serif'
    }
};
