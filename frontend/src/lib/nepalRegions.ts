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
}

export interface NepalHubPreset {
  label: string;
  province: NepalProvince['name'];
  district: string;
  lat: number;
  lng: number;
  defaultRadius: number;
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
  // Koshi (14)
  { name: 'Bhojpur', province: 'Koshi', headquarters: 'Bhojpur', lat: 27.172, lng: 87.048 },
  { name: 'Dhankuta', province: 'Koshi', headquarters: 'Dhankuta', lat: 26.983, lng: 87.345 },
  { name: 'Ilam', province: 'Koshi', headquarters: 'Ilam', lat: 26.911, lng: 87.926 },
  { name: 'Jhapa', province: 'Koshi', headquarters: 'Birtamode / Bhadrapur', lat: 26.64, lng: 87.978 },
  { name: 'Khotang', province: 'Koshi', headquarters: 'Diktel', lat: 27.211, lng: 86.792 },
  { name: 'Morang', province: 'Koshi', headquarters: 'Biratnagar', lat: 26.452, lng: 87.272 },
  { name: 'Okhaldhunga', province: 'Koshi', headquarters: 'Siddhicharan', lat: 27.312, lng: 86.504 },
  { name: 'Panchthar', province: 'Koshi', headquarters: 'Phidim', lat: 27.147, lng: 87.765 },
  { name: 'Sankhuwasabha', province: 'Koshi', headquarters: 'Khandbari', lat: 27.376, lng: 87.206 },
  { name: 'Solukhumbu', province: 'Koshi', headquarters: 'Namche Bazaar / Salleri', lat: 27.742, lng: 86.709 },
  { name: 'Sunsari', province: 'Koshi', headquarters: 'Dharan / Itahari', lat: 26.812, lng: 87.284 },
  { name: 'Taplejung', province: 'Koshi', headquarters: 'Taplejung', lat: 27.354, lng: 87.668 },
  { name: 'Terhathum', province: 'Koshi', headquarters: 'Myanglung', lat: 27.126, lng: 87.538 },
  { name: 'Udayapur', province: 'Koshi', headquarters: 'Gaighat', lat: 26.791, lng: 86.698 },

  // Madhesh (8)
  { name: 'Bara', province: 'Madhesh', headquarters: 'Simara / Kalaiya', lat: 27.093, lng: 85.052 },
  { name: 'Dhanusa', province: 'Madhesh', headquarters: 'Janakpur', lat: 26.729, lng: 85.925 },
  { name: 'Mahottari', province: 'Madhesh', headquarters: 'Bardibas / Jaleshwar', lat: 26.932, lng: 85.882 },
  { name: 'Parsa', province: 'Madhesh', headquarters: 'Birgunj', lat: 27.015, lng: 84.874 },
  { name: 'Rautahat', province: 'Madhesh', headquarters: 'Chandrapur / Gaur', lat: 27.003, lng: 85.33 },
  { name: 'Saptari', province: 'Madhesh', headquarters: 'Rajbiraj', lat: 26.541, lng: 86.746 },
  { name: 'Sarlahi', province: 'Madhesh', headquarters: 'Malangwa', lat: 26.997, lng: 85.569 },
  { name: 'Siraha', province: 'Madhesh', headquarters: 'Lahan / Siraha', lat: 26.736, lng: 86.359 },

  // Bagmati (13)
  { name: 'Bhaktapur', province: 'Bagmati', headquarters: 'Bhaktapur', lat: 27.672, lng: 85.428 },
  { name: 'Chitwan', province: 'Bagmati', headquarters: 'Bharatpur / Sauraha', lat: 27.58, lng: 84.495 },
  { name: 'Dhading', province: 'Bagmati', headquarters: 'Dhading Besi', lat: 27.915, lng: 84.941 },
  { name: 'Dolakha', province: 'Bagmati', headquarters: 'Charikot / Kalinchowk', lat: 27.664, lng: 86.048 },
  { name: 'Kathmandu', province: 'Bagmati', headquarters: 'Kathmandu', lat: 27.715, lng: 85.312 },
  { name: 'Kavrepalanchok', province: 'Bagmati', headquarters: 'Dhulikhel', lat: 27.619, lng: 85.554 },
  { name: 'Lalitpur', province: 'Bagmati', headquarters: 'Patan / Jhamsikhel', lat: 27.676, lng: 85.324 },
  { name: 'Makwanpur', province: 'Bagmati', headquarters: 'Hetauda / Daman', lat: 27.428, lng: 85.032 },
  { name: 'Nuwakot', province: 'Bagmati', headquarters: 'Bidur / Kakani', lat: 27.908, lng: 85.163 },
  { name: 'Ramechhap', province: 'Bagmati', headquarters: 'Manthali', lat: 27.394, lng: 86.061 },
  { name: 'Rasuwa', province: 'Bagmati', headquarters: 'Syabrubesi / Langtang', lat: 28.168, lng: 85.388 },
  { name: 'Sindhuli', province: 'Bagmati', headquarters: 'Sindhulimadhi', lat: 27.269, lng: 85.935 },
  { name: 'Sindhupalchok', province: 'Bagmati', headquarters: 'Helambu / Chautara', lat: 27.872, lng: 85.721 },

  // Gandaki (11)
  { name: 'Baglung', province: 'Gandaki', headquarters: 'Baglung', lat: 28.268, lng: 83.598 },
  { name: 'Gorkha', province: 'Gandaki', headquarters: 'Gorkha / Manaslu', lat: 28.0, lng: 84.633 },
  { name: 'Kaski', province: 'Gandaki', headquarters: 'Pokhara', lat: 28.21, lng: 83.96 },
  { name: 'Lamjung', province: 'Gandaki', headquarters: 'Besisahar', lat: 28.234, lng: 84.376 },
  { name: 'Manang', province: 'Gandaki', headquarters: 'Manang / Chame', lat: 28.602, lng: 84.219 },
  { name: 'Mustang', province: 'Gandaki', headquarters: 'Jomsom / Muktinath', lat: 28.781, lng: 83.723 },
  { name: 'Myagdi', province: 'Gandaki', headquarters: 'Beni / Ghorepani', lat: 28.398, lng: 83.605 },
  { name: 'Nawalpur', province: 'Gandaki', headquarters: 'Kawasoti', lat: 27.654, lng: 84.129 },
  { name: 'Parbat', province: 'Gandaki', headquarters: 'Kushma', lat: 28.221, lng: 83.681 },
  { name: 'Syangja', province: 'Gandaki', headquarters: 'Waling / Putalibazar', lat: 28.076, lng: 83.824 },
  { name: 'Tanahun', province: 'Gandaki', headquarters: 'Bandipur / Damauli', lat: 27.94, lng: 84.406 },

  // Lumbini (12)
  { name: 'Arghakhanchi', province: 'Lumbini', headquarters: 'Sandhikharka', lat: 27.972, lng: 83.125 },
  { name: 'Banke', province: 'Lumbini', headquarters: 'Nepalgunj / Kohalpur', lat: 28.05, lng: 81.617 },
  { name: 'Bardiya', province: 'Lumbini', headquarters: 'Thakurdwara / Gulariya', lat: 28.391, lng: 81.268 },
  { name: 'Dang', province: 'Lumbini', headquarters: 'Ghorahi / Tulsipur', lat: 28.028, lng: 82.433 },
  { name: 'Gulmi', province: 'Lumbini', headquarters: 'Tamghas / Resunga', lat: 28.067, lng: 83.248 },
  { name: 'Kapilvastu', province: 'Lumbini', headquarters: 'Taulihawa', lat: 27.545, lng: 83.054 },
  { name: 'Parasi', province: 'Lumbini', headquarters: 'Ramgram', lat: 27.532, lng: 83.664 },
  { name: 'Palpa', province: 'Lumbini', headquarters: 'Tansen', lat: 27.867, lng: 83.546 },
  { name: 'Pyuthan', province: 'Lumbini', headquarters: 'Swargadwari / Pyuthan', lat: 28.106, lng: 82.82 },
  { name: 'Rolpa', province: 'Lumbini', headquarters: 'Liwang', lat: 28.305, lng: 82.642 },
  { name: 'Rukum East', province: 'Lumbini', headquarters: 'Rukumkot', lat: 28.607, lng: 82.726 },
  { name: 'Rupandehi', province: 'Lumbini', headquarters: 'Butwal / Bhairahawa / Lumbini', lat: 27.62, lng: 83.45 },

  // Karnali (10)
  { name: 'Dailekh', province: 'Karnali', headquarters: 'Dailekh', lat: 28.844, lng: 81.712 },
  { name: 'Dolpa', province: 'Karnali', headquarters: 'Dunai / Phoksundo', lat: 29.102, lng: 82.958 },
  { name: 'Humla', province: 'Karnali', headquarters: 'Simikot', lat: 29.971, lng: 81.818 },
  { name: 'Jajarkot', province: 'Karnali', headquarters: 'Khalanga', lat: 28.698, lng: 82.203 },
  { name: 'Jumla', province: 'Karnali', headquarters: 'Jumla', lat: 29.274, lng: 82.183 },
  { name: 'Kalikot', province: 'Karnali', headquarters: 'Manma', lat: 29.143, lng: 81.688 },
  { name: 'Mugu', province: 'Karnali', headquarters: 'Rara Lake / Gamgadhi', lat: 29.527, lng: 82.091 },
  { name: 'Rukum West', province: 'Karnali', headquarters: 'Musikot', lat: 28.634, lng: 82.463 },
  { name: 'Salyan', province: 'Karnali', headquarters: 'Salyan', lat: 28.376, lng: 82.161 },
  { name: 'Surkhet', province: 'Karnali', headquarters: 'Birendranagar', lat: 28.597, lng: 81.627 },

  // Sudurpashchim (9)
  { name: 'Achham', province: 'Sudurpashchim', headquarters: 'Mangalsen', lat: 29.188, lng: 81.313 },
  { name: 'Baitadi', province: 'Sudurpashchim', headquarters: 'Dasharathchand', lat: 29.554, lng: 80.554 },
  { name: 'Bajhang', province: 'Sudurpashchim', headquarters: 'Chainpur', lat: 29.551, lng: 81.196 },
  { name: 'Bajura', province: 'Sudurpashchim', headquarters: 'Martadi', lat: 29.457, lng: 81.618 },
  { name: 'Dadeldhura', province: 'Sudurpashchim', headquarters: 'Dadeldhura', lat: 29.301, lng: 80.587 },
  { name: 'Darchula', province: 'Sudurpashchim', headquarters: 'Darchula', lat: 29.845, lng: 80.541 },
  { name: 'Doti', province: 'Sudurpashchim', headquarters: 'Dipayal / Khaptad', lat: 29.263, lng: 80.937 },
  { name: 'Kailali', province: 'Sudurpashchim', headquarters: 'Dhangadhi', lat: 28.694, lng: 80.587 },
  { name: 'Kanchanpur', province: 'Sudurpashchim', headquarters: 'Mahendranagar', lat: 28.964, lng: 80.179 },
] as const;

// Representative travel & urban hubs across ALL 7 provinces of Nepal
export const NEPAL_HUB_PRESETS: readonly NepalHubPreset[] = [
  // Koshi
  { label: 'Namche Bazaar (Everest)', province: 'Koshi', district: 'Solukhumbu', lat: 27.8048, lng: 86.7102, defaultRadius: 15000 },
  { label: 'Ilam Tea Gardens', province: 'Koshi', district: 'Ilam', lat: 26.9112, lng: 87.9261, defaultRadius: 15000 },
  { label: 'Biratnagar', province: 'Koshi', district: 'Morang', lat: 26.4525, lng: 87.2718, defaultRadius: 10000 },
  { label: 'Dharan', province: 'Koshi', district: 'Sunsari', lat: 26.8124, lng: 87.2835, defaultRadius: 10000 },
  { label: 'Birtamode', province: 'Koshi', district: 'Jhapa', lat: 26.6401, lng: 87.9778, defaultRadius: 10000 },
  { label: 'Taplejung (Kanchenjunga)', province: 'Koshi', district: 'Taplejung', lat: 27.3542, lng: 87.668, defaultRadius: 25000 },

  // Madhesh
  { label: 'Janakpur', province: 'Madhesh', district: 'Dhanusa', lat: 26.7288, lng: 85.9254, defaultRadius: 10000 },
  { label: 'Birgunj', province: 'Madhesh', district: 'Parsa', lat: 27.0154, lng: 84.8742, defaultRadius: 10000 },

  // Bagmati
  { label: 'Thamel, Kathmandu', province: 'Bagmati', district: 'Kathmandu', lat: 27.7154, lng: 85.3123, defaultRadius: 5000 },
  { label: 'Jhamsikhel, Lalitpur', province: 'Bagmati', district: 'Lalitpur', lat: 27.6797, lng: 85.3055, defaultRadius: 5000 },
  { label: 'Bhaktapur Durbar Square', province: 'Bagmati', district: 'Bhaktapur', lat: 27.6722, lng: 85.4278, defaultRadius: 5000 },
  { label: 'Nagarkot', province: 'Bagmati', district: 'Bhaktapur', lat: 27.7174, lng: 85.5204, defaultRadius: 10000 },
  { label: 'Dhulikhel', province: 'Bagmati', district: 'Kavrepalanchok', lat: 27.6194, lng: 85.5542, defaultRadius: 10000 },
  { label: 'Sauraha, Chitwan', province: 'Bagmati', district: 'Chitwan', lat: 27.5795, lng: 84.4945, defaultRadius: 10000 },
  { label: 'Langtang / Syabrubesi', province: 'Bagmati', district: 'Rasuwa', lat: 28.1676, lng: 85.3879, defaultRadius: 25000 },
  { label: 'Hetauda', province: 'Bagmati', district: 'Makwanpur', lat: 27.4284, lng: 85.0322, defaultRadius: 10000 },

  // Gandaki
  { label: 'Lakeside, Pokhara', province: 'Gandaki', district: 'Kaski', lat: 28.2096, lng: 83.9595, defaultRadius: 5000 },
  { label: 'Bandipur', province: 'Gandaki', district: 'Tanahun', lat: 27.9398, lng: 84.4063, defaultRadius: 10000 },
  { label: 'Manang (Annapurna Circuit)', province: 'Gandaki', district: 'Manang', lat: 28.6656, lng: 84.0222, defaultRadius: 25000 },
  { label: 'Jomsom / Muktinath (Mustang)', province: 'Gandaki', district: 'Mustang', lat: 28.7806, lng: 83.7231, defaultRadius: 25000 },
  { label: 'Ghorepani / Poon Hill', province: 'Gandaki', district: 'Myagdi', lat: 28.4004, lng: 83.6997, defaultRadius: 15000 },
  { label: 'Gorkha', province: 'Gandaki', district: 'Gorkha', lat: 28.0, lng: 84.6333, defaultRadius: 15000 },

  // Lumbini
  { label: 'Butwal', province: 'Lumbini', district: 'Rupandehi', lat: 27.7006, lng: 83.4484, defaultRadius: 10000 },
  { label: 'Lumbini Sacred Garden', province: 'Lumbini', district: 'Rupandehi', lat: 27.4698, lng: 83.2757, defaultRadius: 10000 },
  { label: 'Bhairahawa', province: 'Lumbini', district: 'Rupandehi', lat: 27.504, lng: 83.4564, defaultRadius: 10000 },
  { label: 'Tansen, Palpa', province: 'Lumbini', district: 'Palpa', lat: 27.8667, lng: 83.5464, defaultRadius: 10000 },
  { label: 'Nepalgunj', province: 'Lumbini', district: 'Banke', lat: 28.05, lng: 81.6167, defaultRadius: 10000 },
  { label: 'Bardiya National Park', province: 'Lumbini', district: 'Bardiya', lat: 28.4486, lng: 81.2469, defaultRadius: 25000 },

  // Karnali
  { label: 'Birendranagar, Surkhet', province: 'Karnali', district: 'Surkhet', lat: 28.5974, lng: 81.6272, defaultRadius: 15000 },
  { label: 'Rara Lake, Mugu', province: 'Karnali', district: 'Mugu', lat: 29.527, lng: 82.091, defaultRadius: 25000 },
  { label: 'Jumla', province: 'Karnali', district: 'Jumla', lat: 29.2742, lng: 82.1833, defaultRadius: 25000 },

  // Sudurpashchim
  { label: 'Dhangadhi', province: 'Sudurpashchim', district: 'Kailali', lat: 28.6942, lng: 80.5872, defaultRadius: 15000 },
  { label: 'Mahendranagar', province: 'Sudurpashchim', district: 'Kanchanpur', lat: 28.9639, lng: 80.1792, defaultRadius: 15000 },
] as const;

export function getZoomForRadius(radiusMeters: number): number {
  if (radiusMeters <= 250) return 15.5;
  if (radiusMeters <= 500) return 14.8;
  if (radiusMeters <= 1000) return 14.0;
  if (radiusMeters <= 5000) return 12.8;
  if (radiusMeters <= 15000) return 11.2;
  if (radiusMeters <= 25000) return 10.2;
  return 9.2;
}
