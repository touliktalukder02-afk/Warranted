const fs = require("node:fs"),
  assert = require("node:assert/strict");
const parse = new Function(
  fs.readFileSync("web/scan.js", "utf8") + "; return candidates",
)();
const result = parse(
  "Seller: Example\nInvoice No. IN-123\nPurchase Date: 21-Dec-2026\nProduct: Fridge\nAmount payable: Rs. 45,900.00\nCustomer: Test\nSerial No: X202\nWarranty expiry: 21-12-2028",
);
assert.equal(result.bill_number, "IN-123");
assert.equal(result.amount, "45900.00");
assert.equal(result.warranty_expiry, "2028-12-21");
assert.equal(result.purchase_date, "2026-12-21");
assert.equal(result.name, "Fridge");
assert.equal(result.serial_number, "X202");
assert.equal(result.customer_name, "Test");
assert.equal(parse("Date: 31/02/2026").purchase_date, "");
const e = parse(
  "E-Way Bill No: 345321\nTransport Document Number: 12345\nTransport Document Date: 20-08-2023",
);
assert.equal(e.purchase_date, "");
assert.equal(e.bill_number, "");
assert.equal(e.eway, true);
console.log("Parser checks passed");
const tabular=parse([
"Example Diagnostics",
"Sample A. User Booking",
"Age: 42 Years Booking Date: 01.02.20xx",
"Particulars Rate QTY Amount",
"First service 100.00 1.00 100.00",
"Second service 150.00 1.00 150.00",
"Bill Amount: 250.00",
"Discount Amount: 25.00",
"Final Bill Amount: 225.00",
"Paid Amount: 200.00",
"Due Amount: 25.00",
"Payment",
"Receipt No Date Invoice No. Amount",
"1 RCPT 01 01/02/20XX INV 11 100.00",
"2 RCPT 02 01/02/20XX INV 12 100.00",
"Total 200.00"
].join("\n"))
assert.equal(tabular.amount,"225.00")
assert.equal(tabular.name,"Lab tests (2)")
assert.equal(tabular.customer_name,"Sample A. User")
assert.equal(tabular.purchase_date,"")
assert.equal(tabular.bill_number,"")
assert.deepEqual(tabular.refs,["INV 11","INV 12"])
assert.match(tabular.notes,/Paid ₹200.00/)
assert.match(tabular.notes,/Due ₹25.00/)
console.log("Invoice table checks passed")
const bill=parse([
"Sample Cafe","Type:Dine In","Invoice No, :T7--123 ;",
"Date:2026-12-29 13:18:53 j","Customer Detail }","Name; CUSTOMER",
"Item ing Es","Dinner Plate 1 425.00","SubTotal: 1 425,00",
"Total Invoice Value: a9.","PAY; 491"
].join("\n"))
assert.equal(bill.bill_number,"T7--123")
assert.equal(bill.name,"Dinner Plate")
assert.equal(bill.customer_name,"CUSTOMER")
assert.equal(bill.amount,"491")
assert.equal(bill.payFallback,true)
assert.equal(bill.purchase_date,"2026-12-29")
assert.equal(parse("Total Invoice Value: 491\nPAY: 493").conflict,true)
assert.equal(parse("Paid Amount: 100\nDue Amount: 20\nPAY: 100").amount,"")
console.log("Receipt checks passed")
