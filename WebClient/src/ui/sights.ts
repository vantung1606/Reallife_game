import type { Lot, WorldMap } from '../world/types';

/** Kinds of places a person looks for on the map. */
export interface Sight { id: string; name: string; color: string; icon: string; is: (l: Lot) => boolean }
const kinds = (...k: string[]) => (l: Lot) => k.includes(l.kind);
export const SIGHTS: Sight[] = [
  { id: 'food', name: 'Ăn uống', color: '#b4532a', icon: 'M6 9h10v5a5 5 0 0 1-10 0zM16 10h2a2 2 0 0 1 0 4h-2M9 4v2M13 4v2', is: l => l.shop ? l.shop.style === 'cafe' : l.kind === 'cafe' },
  { id: 'bar', name: 'Bi-a & Bar', color: '#1f7a5c', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 10.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4M12 14.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4', is: kinds('bar') },
  { id: 'shop', name: 'Mua sắm', color: '#8f3f63', icon: 'M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0', is: l => l.shop ? l.shop.style === 'shop' : l.kind === 'mall' || l.kind === 'shop' },
  { id: 'bank', name: 'Ngân hàng', color: '#3b5b8c', icon: 'M4 10l8-5 8 5zM6 10v7M10 10v7M14 10v7M18 10v7M4 19h16', is: kinds('bank') },
  { id: 'hospital', name: 'Bệnh viện', color: '#b3262e', icon: 'M12 5v14M5 12h14', is: kinds('hospital') },
  { id: 'school', name: 'Trường học', color: '#8a6a12', icon: 'M3 9l9-4 9 4-9 4zM7 11v5q5 3 10 0v-5', is: kinds('school') },
  { id: 'stay', name: 'Chung cư, khách sạn', color: '#2f7d86', icon: 'M5 20V4h9v16M14 9h5v11M3 20h18M8 8h.01M11 8h.01M8 12h.01M11 12h.01M8 16h.01M11 16h.01', is: l => l.kind === 'hotel' || l.building?.style === 'apartment' },
  { id: 'casino', name: 'Casino', color: '#8f3f63', icon: 'M12 3l2.600 5.600 6 .8-4.400 4.200 1.100 6L12 16.700 6.700 19.600l1.100-6L3.400 9.400l6-.8z', is: kinds('casino') },
  { id: 'park', name: 'Công viên', color: '#3d7a3a', icon: 'M12 20v-6M12 4l5 7h-3l3 4H7l3-4H7z', is: l => l.kind === 'park' || l.grounds?.style === 'garden' },
  { id: 'fishing', name: 'Câu cá', color: '#2b8fa3', icon: 'M3 12q7-8 14-2l4-3v10l-4-3q-7 6-14-2zM8 11v.01', is: () => false },
  { id: 'farm', name: 'Nông trại', color: '#4f8230', icon: 'M3 20h18M5 20v-8l4.500-3.500L14 12v8M8 20v-4h3v4M17 20v-9M17 13c0-2 1-3 3-3.200M17 15.500c0-2-1-3-2.500-3.200M17 11c-1.500-1-1.500-3 0-4.500 1.500 1.500 1.500 3.500 0 4.500', is: () => false },
  { id: 'racing', name: 'Khu đua xe', color: '#c0392b', icon: 'M4 15l1.800-4.500A3 3 0 0 1 8.600 8.500h6a3 3 0 0 1 2.300 1.100L20 13v3.500h-2M4 15v1.500h2M10 16.500h4M8 18.200a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400M16 18.200a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400M3 5h5M2 8h3', is: () => false },
  { id: 'football', name: 'Sân bóng', color: '#3f8f3a', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 8.200l3.700 2.700-1.400 4.300H9.700l-1.400-4.300zM12 8.200V3.200M15.700 10.900l4.900-1.500M14.300 15.200l2.900 4M9.700 15.200l-2.900 4M8.300 10.900 3.400 9.400', is: () => false },
  { id: 'badminton', name: 'Sân cầu lông', color: '#2f8f83', icon: 'M9.500 13.500a5.200 5.200 0 1 1 5-8.900 5.200 5.200 0 0 1-5 8.900M9.500 13.500 4 21M7.500 4.500l7 8.500M12.500 3l-6 8M17.500 15.500l2.500 2-2 2.500-2.500-2z', is: () => false },
  { id: 'petrol', name: 'Trạm xăng', color: '#d06a2a', icon: 'M5 20V5h8v15M4 20h10M7 8h4v3H7zM13 11h2a2 2 0 0 1 2 2v3.500a1.500 1.500 0 0 0 3 0V9l-3-3', is: () => false },
  { id: 'bus', name: 'Bến xe buýt', color: '#1c8a56', icon: 'M5 4h14v13H5zM5 11h14M8 17v2.500M16 17v2.500M8 14h.01M16 14h.01', is: () => false },
  { id: 'garage', name: 'Gara sửa xe', color: '#1f5c66', icon: 'M14.500 6.500a4.200 4.200 0 0 1 5.300-2.200l-2.700 2.700 1.900 1.900 2.700-2.700a4.200 4.200 0 0 1-5.400 5.400l-7 7a2 2 0 0 1-2.900-2.900l7-7a4.200 4.200 0 0 1 1.100-2.200', is: kinds('garage') },
  { id: 'pets', name: 'Thú cưng', color: '#c2703a', icon: 'M12 12.500c-2.600 0-5 2.700-5 5 0 1.700 1.300 2.500 2.600 2.300h4.800c1.300.2 2.600-.6 2.600-2.300 0-2.300-2.400-5-5-5M5.200 11h.01M9.300 7h.01M14.700 7h.01M18.800 11h.01', is: kinds('pet_center') },
  { id: 'office', name: 'Cơ quan', color: '#4b4f6b', icon: 'M6 20V6h12v14M10 10h4M10 14h4M4 20h16', is: kinds('city_hall', 'court', 'land_registry', 'police', 'post_office') },
  { id: 'site', name: 'Công trường', color: '#a8620f', icon: 'M4 20h16M7 20V5h11M7 5l-3 3M15 5v6M13 11h4v3h-4z', is: l => !!l.site },
  { id: 'yard', name: 'Khu công nghiệp', color: '#5a6a72', icon: 'M4 20V10l5 3v-3l5 3v-3l6 4v6zM8 17h2M13 17h2', is: kinds('yard', 'utility') }
];
export const sightOf = (l: Lot) => SIGHTS.find(s => s.is(l));
/** Where on the map a kind of place is found. Piers stand in the water and not on a plot. */
export const spotsOf = (map: WorldMap, s: Sight): { x: number; z: number }[] => s.id === 'fishing' ? (map.piers ?? []) : s.id === 'farm' ? (map.farm ? [{ x: map.farm.bounds.x1 - 14, z: (map.farm.gate[0] + map.farm.gate[1]) / 2 }] : []) : s.id === 'racing' ? (map.racing ? [{ x: map.racing.bounds.x1 - 14, z: (map.racing.gate[0] + map.racing.gate[1]) / 2 }] : []) : s.id === 'petrol' ? (map.petrol ? [{ x: (map.petrol.bounds.x0 + map.petrol.bounds.x1) / 2, z: (map.petrol.roof.z0 + map.petrol.roof.z1) / 2 }] : []) : s.id === 'bus' ? (map.bus ? [{ x: (map.bus.hall.x0 + map.bus.hall.x1) / 2, z: (map.bus.hall.z0 + map.bus.hall.z1) / 2 }, ...map.bus.lines.map(l => ({ x: l.x, z: l.z }))] : []) : s.id === 'football' ? (map.sports ? [{ x: (map.sports.bounds.x0 + map.sports.bounds.x1) / 2, z: (map.sports.bounds.z0 + map.sports.bounds.z1) / 2 }] : []) : s.id === 'badminton' ? (map.park ? [map.park.stations.find(q => q.action === 'gear') ?? { x: map.park.x, z: map.park.z }] : []) : map.lots.filter(l => sightOf(l) === s).map(({ bounds: b }) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }));
