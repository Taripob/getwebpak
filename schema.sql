-- ตารางเก็บข้อมูลทั้งหมดของระบบ (คีย์-ค่า) Worker สร้างให้เองอัตโนมัติ ไฟล์นี้ไว้อ้างอิง/
CREATE TABLE IF NOT EXISTS kv (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
) WITHOUT ROWID;
