/* รันทุกวันเที่ยงคืนเวลาไทย: ออกบิลค่าธรรมเนียมผู้ขายของเดือนที่ผ่านมา และล็อกผู้ขายที่ค้างชำระเกินกำหนด */
import { runBilling } from "./api.mjs";

export default async () => {
  const r = await runBilling();
  console.log("billing", JSON.stringify(r));
};

export const config = { schedule: "0 17 * * *" };
