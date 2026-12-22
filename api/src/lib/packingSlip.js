import PDFDocument from "pdfkit";

/** Streams a one-page packing slip PDF for a warehouse operator to print and drop in the box. */
export function streamPackingSlip(order, res) {
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `Packing slip ${order.number}` } });
  doc.pipe(res);
  const a = order.shippingAddress || {};

  doc.fontSize(22).font("Helvetica-Bold").text("ShopNest", { continued: false });
  doc.fontSize(10).font("Helvetica").fillColor("#555").text("PACKING SLIP", { characterSpacing: 2 });
  doc.moveUp(2).fontSize(14).fillColor("#000").font("Helvetica-Bold").text(order.number, { align: "right" });
  doc.fontSize(9).font("Helvetica").fillColor("#555").text(`Placed ${new Date(order.createdAt).toISOString().slice(0, 10)}`, { align: "right" });
  doc.moveDown(2);

  doc.fillColor("#000").font("Helvetica-Bold").fontSize(10).text("SHIP TO");
  doc.font("Helvetica").fontSize(11).text([a.name, a.line1, a.line2, `${a.city}, ${a.state} ${a.postalCode}`, a.country, a.phone].filter(Boolean).join("\n"));
  doc.moveDown(0.5).fontSize(9).fillColor("#555").text(`Shipping method: ${order.shippingMethod === "express" ? "EXPRESS" : "Standard"}`);
  doc.moveDown(1.5);

  const cols = [48, 130, 360, 440, 500];
  let y = doc.y;
  doc.fillColor("#000").font("Helvetica-Bold").fontSize(9);
  ["SKU", "ITEM", "SIZE / COLOR", "QTY", "PACKED"].forEach((h, i) => doc.text(h, cols[i], y));
  doc.moveTo(48, y + 14).lineTo(547, y + 14).strokeColor("#999").stroke();
  y += 22;
  doc.font("Helvetica").fontSize(10);
  for (const it of order.items) {
    doc.text(it.sku, cols[0], y, { width: 78 }).text(it.name, cols[1], y, { width: 220 }).text(`${it.size} / ${it.color}`, cols[2], y, { width: 76 }).text(String(it.qty), cols[3], y);
    doc.rect(cols[4], y - 1, 12, 12).strokeColor("#333").stroke();   // tick-box for the packer
    y += 24;
  }
  doc.moveTo(48, y).lineTo(547, y).strokeColor("#ddd").stroke();
  const units = order.items.reduce((s, i) => s + i.qty, 0);
  doc.font("Helvetica-Bold").text(`Total units: ${units}`, 48, y + 12);
  doc.font("Helvetica").fontSize(9).fillColor("#555").text("Thank you for shopping with ShopNest. Returns accepted within 30 days, unworn with tags.", 48, 740, { width: 500, align: "center" });
  doc.end();
}
