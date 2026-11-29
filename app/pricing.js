const byBird = raw => /(?:^|\s)pieza$/i.test(String(raw).trim());
function chargeCents(raw, line) {
 if (!byBird(raw) || !Number.isFinite(line.price)) return line.amount;
 return Math.round((line.qty * line.price + Number.EPSILON) * 100);
}
function perKilo(cents, weight) {
 return weight > 0 ? cents / 100 / weight : null;
}
