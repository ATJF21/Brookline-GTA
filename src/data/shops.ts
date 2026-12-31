/**
 * What the signs say, along each building's front. Real shop names are scenery: every one of these is shut, and stays shut.
 * Names and which building they belong to come from the places in the map data (see docs/MAP_NOTES.md).
 */
export const SHOPS: Record<string, string[]> = {
  pierce: ['Brookline Bank', 'Allium Market', 'L.A. Burdick Chocolates', 'Temptations Cafe'], row: ['CVS Pharmacy', 'Gap', 'The Regal Beagle', 'Buffalo Exchange', 'Maruichi'], cast: ['Bell86', 'Takeshima', 'Good Vibrations', 'Friar Tuck\'s Comics'], arcade: ['Fire Opal', 'The Picture Place', 'Coolidge Corner Arcade', 'Ganko Ittetsu Ramen', 'Arcade Optical'],
  corner: ['Starbucks', 'Topdrawer', 'Finagle A Bagel', 'GameStop', 'CVS', 'Dunkin\'', 'LensCrafters', 'T-Mobile'], shop1: ['Zathmarys', 'Gen Sou En', 'McDonald\'s'], shop2: ['KaBloom', 'Village Vinyl & Hi-Fi', 'J.P. Licks', 'Boston General Store', 'New England Comics', 'Bottega Fiorentina'],
  trust: ['Webster Bank', 'AT&T', 'Lee\'s Burgers', 'Pure Barre', 'Curry House', 'Santander Bank', 'Michael\'s Deli'], bank: ['Bank of America'], market: ['Neena\'s Lighting', '16 Handles', 'Dumpling Daughter', 'Bruegger\'s Bagels'], pelham: ['Kawa', 'Fugakyu', 'Tsunami', 'Jerusalem Pita Grill'],
  south: ['Khao Sarn', 'Shaking Crab', 'Prairie Fire', 'Lineage', 'Subway'], centre: ['Lady Grace', 'Club Pilates', 'Seven Subs'], centre2: ['Party Favors'], willard: ['Pier 1 Imports', 'Rani Indian Bistro', 'Wild Goose Chase', 'Vitamin World'],
  larkin: ['Osaka', 'Mecha Noodle Bar', 'OTTO', 'Peet\'s Coffee'], larkinN: ['Brooklyn Ramen', 'VOM FASS'], larkinS: ['PLNT Burger', 'Friendly\'s'],
  any: ['Star Pizza', 'Flake Bakery', 'Boca Grande', 'Los Amigos', 'Mint Julep', 'Walter\'s Jewelry', 'Teehee', 'Staples', 'School of Rock', 'GPS Wine & Spirits', 'Firenze', 'Miraku'],
};
