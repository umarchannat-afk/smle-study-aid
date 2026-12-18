/** Local-network addresses of this Mac (private IPv4 ranges only) and its Bonjour name, for iPad access. */
const os = require("node:os");
function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if (a.family !== "IPv4" || a.internal) continue;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) out.push(a.address);
  }
  return [...new Set(out)];
}
function bonjourName() {
  const h = os.hostname().replace(/\.local$/i, "");
  return /^[A-Za-z0-9-]+$/.test(h) ? `${h}.local` : null;
}
module.exports = { lanAddresses, bonjourName };
