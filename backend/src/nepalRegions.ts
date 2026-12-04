export interface NepalProvince {
  name:
    | 'Koshi'
    | 'Madhesh'
    | 'Bagmati'
    | 'Gandaki'
    | 'Lumbini'
    | 'Karnali'
    | 'Sudurpashchim';
  capital: string;
  lat: number;
  lng: number;
  zoom: number;
}

export interface NepalDistrict {
  name: string;
  province: NepalProvince['name'];
  headquarters: string;
  lat: number;
  lng: number;
  aliases?: string[];
}

export const NEPAL_CENTER = { lat: 28.3949, lng: 84.124, zoom: 6.4 } as const;

export const NEPAL_PROVINCES: readonly NepalProvince[] = [
  { name: 'Koshi', capital: 'Biratnagar', lat: 27.05, lng: 87.3, zoom: 8.0 },
  { name: 'Madhesh', capital: 'Janakpur', lat: 26.85, lng: 85.9, zoom: 8.3 },
  { name: 'Bagmati', capital: 'Hetauda', lat: 27.7, lng: 85.35, zoom: 8.3 },
  { name: 'Gandaki', capital: 'Pokhara', lat: 28.35, lng: 84.05, zoom: 8.2 },
  { name: 'Lumbini', capital: 'Deukhuri', lat: 27.95, lng: 82.8, zoom: 8.0 },
  { name: 'Karnali', capital: 'Birendranagar', lat: 29.15, lng: 82.1, zoom: 7.8 },
  { name: 'Sudurpashchim', capital: 'Godawari', lat: 29.25, lng: 80.85, zoom: 8.0 },
] as const;

// Complete official 77 districts of Nepal across all 7 provinces
export const NEPAL_DISTRICTS: readonly NepalDistrict[] = [
  // 1. Koshi Province (14 districts)
  { name: 'Bhojpur', province: 'Koshi', headquarters: 'Bhojpur', lat: 27.172, lng: 87.048 },
  { name: 'Dhankuta', province: 'Koshi', headquarters: 'Dhankuta', lat: 26.983, lng: 87.345 },
  { name: 'Ilam', province: 'Koshi', headquarters: 'Ilam', lat: 26.911, lng: 87.926 },
  { name: 'Jhapa', province: 'Koshi', headquarters: 'Bhadrapur / Birtamode', lat: 26.64, lng: 87.978 },
  { name: 'Khotang', province: 'Koshi', headquarters: 'Diktel', lat: 27.211, lng: 86.792 },
  { name: 'Morang', province: 'Koshi', headquarters: 'Biratnagar', lat: 26.452, lng: 87.272 },
  { name: 'Okhaldhunga', province: 'Koshi', headquarters: 'Siddhicharan', lat: 27.312, lng: 86.504 },
  { name: 'Panchthar', province: 'Koshi', headquarters: 'Phidim', lat: 27.147, lng: 87.765 },
  { name: 'Sankhuwasabha', province: 'Koshi', headquarters: 'Khandbari', lat: 27.376, lng: 87.206 },
  { name: 'Solukhumbu', province: 'Koshi', headquarters: 'Salleri / Namche Bazaar', lat: 27.742, lng: 86.709 },
  { name: 'Sunsari', province: 'Koshi', headquarters: 'Inaruwa / Dharan', lat: 26.812, lng: 87.284 },
  { name: 'Taplejung', province: 'Koshi', headquarters: 'Taplejung', lat: 27.354, lng: 87.668 },
  { name: 'Terhathum', province: 'Koshi', headquarters: 'Myanglung', lat: 27.126, lng: 87.538, aliases: ['Tehrathum'] },
  { name: 'Udayapur', province: 'Koshi', headquarters: 'Gaighat', lat: 26.791, lng: 86.698 },

  // 2. Madhesh Province (8 districts)
  { name: 'Bara', province: 'Madhesh', headquarters: 'Kalaiya / Simara', lat: 27.093, lng: 85.052 },
  { name: 'Dhanusa', province: 'Madhesh', headquarters: 'Janakpur', lat: 26.729, lng: 85.925, aliases: ['Dhanusha'] },
  { name: 'Mahottari', province: 'Madhesh', headquarters: 'Jaleshwar / Bardibas', lat: 26.932, lng: 85.882 },
  { name: 'Parsa', province: 'Madhesh', headquarters: 'Birgunj', lat: 27.015, lng: 84.874 },
  { name: 'Rautahat', province: 'Madhesh', headquarters: 'Gaur / Chandrapur', lat: 27.003, lng: 85.33 },
  { name: 'Saptari', province: 'Madhesh', headquarters: 'Rajbiraj', lat: 26.541, lng: 86.746 },
  { name: 'Sarlahi', province: 'Madhesh', headquarters: 'Malangwa', lat: 26.997, lng: 85.569 },
  { name: 'Siraha', province: 'Madhesh', headquarters: 'Siraha / Lahan', lat: 26.736, lng: 86.359 },

  // 3. Bagmati Province (13 districts)
  { name: 'Bhaktapur', province: 'Bagmati', headquarters: 'Bhaktapur', lat: 27.672, lng: 85.428 },
  { name: 'Chitwan', province: 'Bagmati', headquarters: 'Bharatpur / Sauraha', lat: 27.58, lng: 84.495, aliases: ['Chitawan'] },
  { name: 'Dhading', province: 'Bagmati', headquarters: 'Nilkantha / Dhading Besi', lat: 27.915, lng: 84.941 },
  { name: 'Dolakha', province: 'Bagmati', headquarters: 'Charikot / Jiri', lat: 27.664, lng: 86.048 },
  { name: 'Kathmandu', province: 'Bagmati', headquarters: 'Kathmandu', lat: 27.715, lng: 85.312 },
  { name: 'Kavrepalanchok', province: 'Bagmati', headquarters: 'Dhulikhel', lat: 27.619, lng: 85.554, aliases: ['Kavre'] },
  { name: 'Lalitpur', province: 'Bagmati', headquarters: 'Patan', lat: 27.676, lng: 85.324 },
  { name: 'Makwanpur', province: 'Bagmati', headquarters: 'Hetauda', lat: 27.428, lng: 85.032 },
  { name: 'Nuwakot', province: 'Bagmati', headquarters: 'Bidur', lat: 27.908, lng: 85.163 },
  { name: 'Ramechhap', province: 'Bagmati', headquarters: 'Manthali', lat: 27.394, lng: 86.061 },
  { name: 'Rasuwa', province: 'Bagmati', headquarters: 'Dhunche / Syabrubesi', lat: 28.168, lng: 85.388 },
  { name: 'Sindhuli', province: 'Bagmati', headquarters: 'Sindhulimadhi', lat: 27.269, lng: 85.935 },
  { name: 'Sindhupalchok', province: 'Bagmati', headquarters: 'Chautara / Helambu', lat: 27.872, lng: 85.721 },

  // 4. Gandaki Province (11 districts)
  { name: 'Baglung', province: 'Gandaki', headquarters: 'Baglung', lat: 28.268, lng: 83.598 },
  { name: 'Gorkha', province: 'Gandaki', headquarters: 'Gorkha', lat: 28.0, lng: 84.633 },
  { name: 'Kaski', province: 'Gandaki', headquarters: 'Pokhara', lat: 28.21, lng: 83.96 },
  { name: 'Lamjung', province: 'Gandaki', headquarters: 'Besisahar', lat: 28.234, lng: 84.376 },
  { name: 'Manang', province: 'Gandaki', headquarters: 'Chame / Manang', lat: 28.602, lng: 84.219 },
  { name: 'Mustang', province: 'Gandaki', headquarters: 'Jomsom / Lo Manthang', lat: 28.781, lng: 83.723 },
  { name: 'Myagdi', province: 'Gandaki', headquarters: 'Beni / Ghorepani', lat: 28.398, lng: 83.605 },
  { name: 'Nawalpur', province: 'Gandaki', headquarters: 'Kawasoti', lat: 27.654, lng: 84.129, aliases: ['Nawalparasi East'] },
  { name: 'Parbat', province: 'Gandaki', headquarters: 'Kushma', lat: 28.221, lng: 83.681 },
  { name: 'Syangja', province: 'Gandaki', headquarters: 'Putalibazar / Waling', lat: 28.076, lng: 83.824 },
  { name: 'Tanahun', province: 'Gandaki', headquarters: 'Damauli / Bandipur', lat: 27.94, lng: 84.406, aliases: ['Tanahu'] },

  // 5. Lumbini Province (12 districts)
  { name: 'Arghakhanchi', province: 'Lumbini', headquarters: 'Sandhikharka', lat: 27.972, lng: 83.125 },
  { name: 'Banke', province: 'Lumbini', headquarters: 'Nepalgunj / Kohalpur', lat: 28.05, lng: 81.617 },
  { name: 'Bardiya', province: 'Lumbini', headquarters: 'Gulariya / Thakurdwara', lat: 28.391, lng: 81.268 },
  { name: 'Dang', province: 'Lumbini', headquarters: 'Ghorahi / Tulsipur', lat: 28.028, lng: 82.433 },
  { name: 'Gulmi', province: 'Lumbini', headquarters: 'Tamghas', lat: 28.067, lng: 83.248 },
  { name: 'Kapilvastu', province: 'Lumbini', headquarters: 'Taulihawa', lat: 27.545, lng: 83.054, aliases: ['Kapilbastu'] },
  { name: 'Parasi', province: 'Lumbini', headquarters: 'Ramgram', lat: 27.532, lng: 83.664, aliases: ['Nawalparasi West'] },
  { name: 'Palpa', province: 'Lumbini', headquarters: 'Tansen', lat: 27.867, lng: 83.546 },
  { name: 'Pyuthan', province: 'Lumbini', headquarters: 'Pyuthan / Swargadwari', lat: 28.106, lng: 82.82 },
  { name: 'Rolpa', province: 'Lumbini', headquarters: 'Liwang', lat: 28.305, lng: 82.642 },
  { name: 'Rukum East', province: 'Lumbini', headquarters: 'Rukumkot', lat: 28.607, lng: 82.726 },
  { name: 'Rupandehi', province: 'Lumbini', headquarters: 'Bhairahawa / Butwal / Lumbini', lat: 27.62, lng: 83.45 },

  // 6. Karnali Province (10 districts)
  { name: 'Dailekh', province: 'Karnali', headquarters: 'Narayan', lat: 28.844, lng: 81.712 },
  { name: 'Dolpa', province: 'Karnali', headquarters: 'Dunai', lat: 29.102, lng: 82.958 },
  { name: 'Humla', province: 'Karnali', headquarters: 'Simikot', lat: 29.971, lng: 81.818 },
  { name: 'Jajarkot', province: 'Karnali', headquarters: 'Khalanga', lat: 28.698, lng: 82.203 },
  { name: 'Jumla', province: 'Karnali', headquarters: 'Chandannath', lat: 29.274, lng: 82.183 },
  { name: 'Kalikot', province: 'Karnali', headquarters: 'Manma', lat: 29.143, lng: 81.688 },
  { name: 'Mugu', province: 'Karnali', headquarters: 'Gamgadhi / Rara', lat: 29.527, lng: 82.091 },
  { name: 'Rukum West', province: 'Karnali', headquarters: 'Musikot', lat: 28.634, lng: 82.463 },
  { name: 'Salyan', province: 'Karnali', headquarters: 'Salyan', lat: 28.376, lng: 82.161 },
  { name: 'Surkhet', province: 'Karnali', headquarters: 'Birendranagar', lat: 28.597, lng: 81.627 },

  // 7. Sudurpashchim Province (9 districts)
  { name: 'Achham', province: 'Sudurpashchim', headquarters: 'Mangalsen / Sanphebagar', lat: 29.188, lng: 81.313 },
  { name: 'Baitadi', province: 'Sudurpashchim', headquarters: 'Dasharathchand', lat: 29.554, lng: 80.554 },
  { name: 'Bajhang', province: 'Sudurpashchim', headquarters: 'Jayaprithvi / Chainpur', lat: 29.551, lng: 81.196 },
  { name: 'Bajura', province: 'Sudurpashchim', headquarters: 'Martadi', lat: 29.457, lng: 81.618 },
  { name: 'Dadeldhura', province: 'Sudurpashchim', headquarters: 'Amargadhi', lat: 29.301, lng: 80.587 },
  { name: 'Darchula', province: 'Sudurpashchim', headquarters: 'Mahakali', lat: 29.845, lng: 80.541 },
  { name: 'Doti', province: 'Sudurpashchim', headquarters: 'Dipayal Silgadhi', lat: 29.263, lng: 80.937 },
  { name: 'Kailali', province: 'Sudurpashchim', headquarters: 'Dhangadhi', lat: 28.694, lng: 80.587 },
  { name: 'Kanchanpur', province: 'Sudurpashchim', headquarters: 'Bhimdatta / Mahendranagar', lat: 28.964, lng: 80.179 },
] as const;

export const VALID_PROVINCE_NAMES = NEPAL_PROVINCES.map((p) => p.name);

const districtLookup = new Map<string, NepalDistrict>();
for (const d of NEPAL_DISTRICTS) {
  districtLookup.set(d.name.toLowerCase(), d);
  for (const alias of d.aliases || []) {
    districtLookup.set(alias.toLowerCase(), d);
  }
}

export function normalizeProvince(raw: unknown): NepalProvince['name'] | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  const match = NEPAL_PROVINCES.find((p) => p.name.toLowerCase() === trimmed);
  return match ? match.name : null;
}

export function normalizeDistrict(raw: unknown): NepalDistrict | null {
  if (typeof raw !== 'string') return null;
  return districtLookup.get(raw.trim().toLowerCase()) || null;
}

export function inferNearestDistrict(lat: number, lng: number): NepalDistrict {
  let closest = NEPAL_DISTRICTS[0];
  let minSq = Infinity;
  for (const d of NEPAL_DISTRICTS) {
    const dLat = d.lat - lat;
    const dLng = d.lng - lng;
    const sq = dLat * dLat + dLng * dLng;
    if (sq < minSq) {
      minSq = sq;
      closest = d;
    }
  }
  return closest;
}
