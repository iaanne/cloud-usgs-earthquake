// Pemetaan kasar koordinat grid (lon_lat) ke nama wilayah yang mudah dibaca.
// Kotak dibuat longgar dan berurutan dari yang paling spesifik; dipakai untuk
// label tampilan, bukan untuk analisis geospasial presisi.

type Box = {
  name: string;
  lat: [number, number];
  lon: [number, number];
};

const BOXES: Box[] = [
  // Indonesia
  { name: "Sumatera", lat: [-6, 6], lon: [95, 106] },
  { name: "Jawa", lat: [-9, -5.5], lon: [105, 115] },
  { name: "Bali & Nusa Tenggara", lat: [-11, -8], lon: [115, 125] },
  { name: "Kalimantan", lat: [-4, 7], lon: [108, 119] },
  { name: "Sulawesi", lat: [-6, 2], lon: [118, 126] },
  { name: "Maluku", lat: [-9, 3], lon: [125, 132] },
  { name: "Papua", lat: [-10, 0], lon: [131, 151] },

  // Asia-Pasifik
  { name: "Filipina", lat: [5, 21], lon: [116, 127] },
  { name: "Papua Nugini", lat: [-12, -1], lon: [140, 156] },
  { name: "Selandia Baru", lat: [-48, -34], lon: [165, 180] },
  { name: "Tonga–Kermadec", lat: [-35, -12], lon: [175, -170] },
  { name: "Fiji & Vanuatu", lat: [-22, -12], lon: [165, 175] },
  { name: "Kepulauan Solomon", lat: [-12, -4], lon: [154, 165] },
  { name: "Australia", lat: [-45, -10], lon: [112, 155] },
  { name: "Hawaii", lat: [15, 30], lon: [-170, -150] },
  { name: "Taiwan", lat: [21, 26], lon: [119, 123] },
  { name: "Jepang", lat: [24, 46], lon: [128, 147] },
  { name: "Kepulauan Kuril & Kamchatka", lat: [44, 57], lon: [145, 165] },
  { name: "Kepulauan Aleut", lat: [48, 56], lon: [170, -155] },
  { name: "Mariana & Guam", lat: [10, 22], lon: [140, 148] },
  { name: "Kaledonia Baru", lat: [-24, -18], lon: [160, 170] },

  // Asia daratan
  { name: "Myanmar & Thailand", lat: [8, 28], lon: [92, 106] },
  { name: "Himalaya (Nepal–India utara)", lat: [26, 37], lon: [70, 98] },
  { name: "India", lat: [8, 26], lon: [68, 92] },
  { name: "Asia Tengah", lat: [35, 48], lon: [50, 90] },
  { name: "Turki & Iran", lat: [25, 42], lon: [26, 64] },
  { name: "Semenanjung Arab", lat: [12, 30], lon: [35, 60] },
  { name: "Kaukasus", lat: [38, 45], lon: [40, 50] },

  // Eropa & Atlantik
  { name: "Mediterania (Italia–Yunani)", lat: [35, 46], lon: [12, 30] },
  { name: "Islandia", lat: [60, 68], lon: [-25, -10] },

  // Amerika
  { name: "Alaska", lat: [50, 63], lon: [-170, -135] },
  { name: "Pantai barat Kanada–AS", lat: [32, 55], lon: [-132, -118] },
  { name: "Meksiko", lat: [14, 32], lon: [-118, -95] },
  { name: "Amerika Tengah", lat: [6, 17], lon: [-95, -77] },
  { name: "Karibia", lat: [10, 24], lon: [-85, -60] },
  { name: "Amerika Selatan utara", lat: [-5, 12], lon: [-80, -60] },
  { name: "Peru", lat: [-18, -5], lon: [-82, -68] },
  { name: "Chili", lat: [-40, -17], lon: [-76, -68] },
  { name: "Chili selatan & Argentina", lat: [-56, -40], lon: [-76, -63] },

  // Afrika
  { name: "Afrika Timur (Rift)", lat: [-12, 15], lon: [28, 42] },
  { name: "Afrika Utara", lat: [25, 37], lon: [-12, 35] },
  { name: "Afrika Selatan", lat: [-35, -22], lon: [16, 33] },
];

function inLon(lon: number, min: number, max: number): boolean {
  // Nilai min > max berarti kotak melewati garis bujur 180 (mis. 175 sampai -170).
  return min > max ? lon >= min || lon <= max : lon >= min && lon <= max;
}

export function regionName(lat: number, lon: number): string {
  for (const box of BOXES) {
    if (lat >= box.lat[0] && lat <= box.lat[1] && inLon(lon, box.lon[0], box.lon[1])) {
      return box.name;
    }
  }

  if (lat >= 60) return "Arktik";
  if (lat <= -55) return "Samudra Selatan";
  if (lon >= 20 && lon <= 110 && lat < 25) return "Samudra Hindia";
  if (lon > 110 || lon < -70) return "Samudra Pasifik";
  return "Samudra Atlantik";
}
