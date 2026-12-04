export interface CoastalPoint {
  id: string;
  name: string;
  label: string;
  country: string;
  latitude: number;
  longitude: number;
}

// Representative coastal forecast points, not navigation waypoints or surf-safety advice.
export const coastalPoints: readonly CoastalPoint[] = [
  { id: "la-marsa", name: "La Marsa, Tunisia", label: "La Marsa", country: "Tunisia", latitude: 36.887, longitude: 10.349 },
  { id: "hammamet", name: "Hammamet, Tunisia", label: "Hammamet", country: "Tunisia", latitude: 36.392, longitude: 10.624 },
  { id: "gammarth", name: "Gammarth, Tunisia", label: "Gammarth", country: "Tunisia", latitude: 36.929, longitude: 10.291 },
  { id: "la-goulette", name: "La Goulette, Tunisia", label: "La Goulette", country: "Tunisia", latitude: 36.821, longitude: 10.315 },
  { id: "bizerte", name: "Bizerte, Tunisia", label: "Bizerte", country: "Tunisia", latitude: 37.288, longitude: 9.884 },
  { id: "raf-raf", name: "Raf Raf, Tunisia", label: "Raf Raf", country: "Tunisia", latitude: 37.193, longitude: 10.214 },
  { id: "ghar-el-melh", name: "Ghar El Melh, Tunisia", label: "Ghar El Melh", country: "Tunisia", latitude: 37.156, longitude: 10.239 },
  { id: "tabarka", name: "Tabarka, Tunisia", label: "Tabarka", country: "Tunisia", latitude: 36.96, longitude: 8.766 },
  { id: "el-haouaria", name: "El Haouaria, Tunisia", label: "El Haouaria", country: "Tunisia", latitude: 37.054, longitude: 11.008 },
  { id: "kelibia", name: "Kelibia, Tunisia", label: "Kelibia", country: "Tunisia", latitude: 36.841, longitude: 11.125 },
  { id: "korba", name: "Korba, Tunisia", label: "Korba", country: "Tunisia", latitude: 36.571, longitude: 10.874 },
  { id: "nabeul", name: "Nabeul, Tunisia", label: "Nabeul", country: "Tunisia", latitude: 36.443, longitude: 10.751 },
  { id: "chott-mariem", name: "Chott Mariem, Tunisia", label: "Chott Mariem", country: "Tunisia", latitude: 35.947, longitude: 10.558 },
  { id: "sousse", name: "Sousse, Tunisia", label: "Sousse", country: "Tunisia", latitude: 35.84, longitude: 10.638 },
  { id: "monastir", name: "Monastir, Tunisia", label: "Monastir", country: "Tunisia", latitude: 35.777, longitude: 10.839 },
  { id: "mahdia", name: "Mahdia, Tunisia", label: "Mahdia", country: "Tunisia", latitude: 35.52, longitude: 11.05 },
  { id: "djerba", name: "Djerba, Tunisia", label: "Djerba", country: "Tunisia", latitude: 33.845, longitude: 11.029 },
  { id: "zarzis", name: "Zarzis, Tunisia", label: "Zarzis", country: "Tunisia", latitude: 33.506, longitude: 11.125 },
  { id: "sidi-bou-said-beach", name: "Sidi Bou Saïd Beach, Tunisia", label: "Sidi Bou Saïd Beach", country: "Tunisia", latitude: 36.86605, longitude: 10.34813 },
  { id: "cap-serrat-beach", name: "Cap Serrat Beach, Tunisia", label: "Cap Serrat Beach", country: "Tunisia", latitude: 37.21844, longitude: 9.22591 },
  { id: "sidi-ali-el-mekki-beach", name: "Sidi Ali El Mekki Beach, Tunisia", label: "Sidi Ali El Mekki Beach", country: "Tunisia", latitude: 37.17032, longitude: 10.25346 },
  { id: "el-mansoura-beach", name: "El Mansoura Beach (Kélibia), Tunisia", label: "El Mansoura Beach (Kélibia)", country: "Tunisia", latitude: 36.8524, longitude: 11.1265 },
  { id: "sidi-mahrez-beach", name: "Sidi Mahrez Beach (Djerba), Tunisia", label: "Sidi Mahrez Beach (Djerba)", country: "Tunisia", latitude: 33.86552, longitude: 10.97257 },
  { id: "taghazout", name: "Taghazout, Morocco", label: "Taghazout", country: "Morocco", latitude: 30.535, longitude: -9.71 },
  { id: "agadir", name: "Agadir, Morocco", label: "Agadir", country: "Morocco", latitude: 30.41, longitude: -9.611 },
  { id: "essaouira", name: "Essaouira, Morocco", label: "Essaouira", country: "Morocco", latitude: 31.502, longitude: -9.769 },
  { id: "biarritz", name: "Biarritz, France", label: "Biarritz", country: "France", latitude: 43.484, longitude: -1.578 },
  { id: "hossegor", name: "Hossegor, France", label: "Hossegor", country: "France", latitude: 43.663, longitude: -1.446 },
  { id: "lacanau", name: "Lacanau Océan, France", label: "Lacanau Océan", country: "France", latitude: 44.999, longitude: -1.207 },
  { id: "peniche", name: "Peniche, Portugal", label: "Peniche", country: "Portugal", latitude: 39.347, longitude: -9.358 },
  { id: "nazare", name: "Nazaré, Portugal", label: "Nazaré", country: "Portugal", latitude: 39.609, longitude: -9.085 },
  { id: "ericeira", name: "Ericeira, Portugal", label: "Ericeira", country: "Portugal", latitude: 38.981, longitude: -9.423 },
  { id: "san-sebastian", name: "San Sebastián, Spain", label: "San Sebastián", country: "Spain", latitude: 43.328, longitude: -1.977 },
  { id: "mundaka", name: "Mundaka, Spain", label: "Mundaka", country: "Spain", latitude: 43.407, longitude: -2.692 },
  { id: "las-palmas", name: "Las Palmas (Las Canteras), Spain", label: "Las Palmas (Las Canteras)", country: "Spain", latitude: 28.142, longitude: -15.437 },
  { id: "newquay", name: "Newquay, United Kingdom", label: "Newquay", country: "United Kingdom", latitude: 50.414, longitude: -5.105 },
  { id: "bundoran", name: "Bundoran, Ireland", label: "Bundoran", country: "Ireland", latitude: 54.48, longitude: -8.282 },
  { id: "santa-cruz", name: "Santa Cruz, United States", label: "Santa Cruz", country: "United States", latitude: 36.95, longitude: -122.027 },
  { id: "huntington-beach", name: "Huntington Beach, United States", label: "Huntington Beach", country: "United States", latitude: 33.655, longitude: -118.006 },
  { id: "oahu-north-shore", name: "Oʻahu North Shore, United States", label: "Oʻahu North Shore", country: "United States", latitude: 21.67, longitude: -158.05 },
  { id: "bondi", name: "Bondi Beach, Australia", label: "Bondi Beach", country: "Australia", latitude: -33.891, longitude: 151.278 },
  { id: "torquay", name: "Torquay (Bells Beach), Australia", label: "Torquay (Bells Beach)", country: "Australia", latitude: -38.374, longitude: 144.282 },
  { id: "bali-uluwatu", name: "Uluwatu, Indonesia", label: "Uluwatu", country: "Indonesia", latitude: -8.814, longitude: 115.084 },
  { id: "jeffreys-bay", name: "Jeffreys Bay, South Africa", label: "Jeffreys Bay", country: "South Africa", latitude: -34.041, longitude: 24.933 },
  { id: "muizenberg", name: "Muizenberg, South Africa", label: "Muizenberg", country: "South Africa", latitude: -34.112, longitude: 18.475 },
  { id: "florianopolis", name: "Joaquina, Florianópolis, Brazil", label: "Joaquina, Florianópolis", country: "Brazil", latitude: -27.633, longitude: -48.448 },
  { id: "ichinomiya", name: "Ichinomiya, Japan", label: "Ichinomiya", country: "Japan", latitude: 35.361, longitude: 140.395 },
];
