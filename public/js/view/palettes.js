// Colours of everything in the model that is not a stage of building. Stage colours are in data/catalog.json.
export const PALETTES = {
  tesla: {
    sky: ['#cddded', '#f6f8fa'], ground: '#e4e5d9', wood: '#cdd5b8', earth: '#e2d5ba', water: '#aecae1', pad: '#d8d5cd', lot: '#cdd1d6',
    car: ['rgba(246,247,249,0.95)', 'rgba(58,68,84,0.82)', 'rgba(150,158,170,0.9)'], road: '#c0c5cb', roadBig: '#b0b6be', mark: '#eef1f4',
    grass: '#cbd4b6', steel: '#3d4d63', glass: '#44566b', unit: ['#b9c0c9', '#dde1e6'], shingle: [[168, 150, 136], [150, 146, 144], [178, 164, 150]],
    wall: [205, 211, 219], roof: [[245, 247, 249], [234, 237, 241], [224, 228, 233]], roofUnit: ['#cfd5dc', '#8f9aa8'],
    tree: ['#6f8a5e', '#7d9769', '#86a174', '#93ab80'], line: '15,27,42', shadow: 0.2,
    change: '#d6342c', changeFill: 'rgba(214,52,44,0.16)', select: '#171a20', selectFill: 'rgba(23,26,32,0.14)',
    label: '#34445a', halo: 'rgba(255,255,255,0.85)', compass: ['#ffffff', '#b9bdc2', '#171a20'],
    crane: ['#414b58', '#e3a008', '#2b3440', '#f0b429'], stack: ['#5a6a80', '#4f5f75']
  },
  spacex: {
    sky: ['#000000', '#0a0e14'], ground: '#12161b', wood: '#141c18', earth: '#2b261d', water: '#10263a', pad: '#20242a', lot: '#1c2128',
    car: ['rgba(205,211,219,0.8)', 'rgba(92,102,116,0.85)', 'rgba(140,148,160,0.8)'], road: '#323842', roadBig: '#434a55', mark: '#8d97a5',
    grass: '#1d2820', steel: '#b4c2d4', glass: '#1d2733', unit: ['#7d8794', '#a7b0bc'], shingle: [[92, 82, 76], [80, 80, 84], [100, 92, 84]],
    wall: [96, 105, 118], roof: [[156, 164, 176], [140, 148, 160], [126, 134, 146]], roofUnit: ['#a9b2be', '#5d6672'],
    tree: ['#24392b', '#2b4433', '#314d3a', '#385741'], line: '0,0,0', shadow: 0.42,
    change: '#6ab8ff', changeFill: 'rgba(106,184,255,0.22)', select: '#ffffff', selectFill: 'rgba(255,255,255,0.16)',
    label: '#d5dbe4', halo: 'rgba(0,0,0,0.8)', compass: ['#0f1216', '#3a404a', '#f0f0fa'],
    crane: ['#7b8694', '#e3a008', '#c6cfda', '#f0b429'], stack: ['#8b97a8', '#77839a']
  }
};
