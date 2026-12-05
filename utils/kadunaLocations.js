/**
 * utils/kadunaLocations.js
 * ------------------------
 * Loads Kaduna State's 23 LGAs and 255 wards from data/kaduna-lgas-wards.json
 * (sourced from github.com/temikeezy/nigeria-geojson-data, MIT License)
 * and provides fast server-side validation.
 */

const fs = require('fs');
const path = require('path');

const dataPath = path.join(__dirname, '..', 'data', 'kaduna-lgas-wards.json');
const kadunaData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

const lgaToWards = new Map();
for (const lga of kadunaData.lgas || []) {
  lgaToWards.set(lga.name, new Set(lga.wards || []));
}

/**
 * Validates that both lga and ward exist in Kaduna State and that ward belongs to lga.
 */
function isValidKadunaLgaWard(lga, ward) {
  if (!lga || !ward) return false;
  const wards = lgaToWards.get(lga);
  return Boolean(wards && wards.has(ward));
}

function getKadunaData() {
  return kadunaData;
}

module.exports = {
  isValidKadunaLgaWard,
  getKadunaData,
};
