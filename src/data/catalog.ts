// The built-in offense for each kind of football: a formation, then what it runs.
// "Left" is the same thing the other way around. Every formation gets at least one.
// Defenses aren't listed, since each defensive formation is already a whole play.
export const CATALOG: Record<string, [formation: string, concept: string][]> = {
  'flag-5': [
    ['Spread', 'Slants'], ['Trips', 'Mesh'], ['Trips Left', 'Flood'], ['Bunch', 'Smash'],
    ['Bunch Left', 'Jet Sweep'], ['Stack', 'Flood'], ['Split Back', 'Curl-Flat'], ['Trips', 'Jet Sweep'],
  ],
  'flag-7': [
    ['Spread', 'Slants'], ['Trips', 'Flood'], ['Trips Left', 'Sweep'], ['Bunch', 'Smash'],
    ['Bunch Left', 'Mesh'], ['Empty', 'Four Verts'], ['Stack', 'Levels'], ['Spread', 'Jet Sweep'],
  ],
  passing: [
    ['Spread', 'Slants'], ['Spread', 'Curl-Flat'], ['Trips', 'Flood'], ['Trips Left', 'Smash'],
    ['Bunch', 'Hitches'], ['Bunch Left', 'Levels'], ['Empty', 'Four Verts'], ['Stack', 'Mesh'],
  ],
  six: [
    ['Spread', 'Sweep'], ['Tight', 'Dive'], ['Tight', 'Curl-Flat'], ['Empty', 'Four Verts'],
    ['Trips', 'Smash'], ['Trips Left', 'QB Keeper'], ['Bunch', 'Flood'], ['Bunch Left', 'Mesh'],
  ],
  eight: [
    ['Spread', 'Sweep'], ['Spread', 'Slants'], ['Trips', 'Flood'], ['Trips Left', 'QB Keeper'],
    ['I-Form', 'Dive'], ['Empty', 'Levels'], ['Bunch', 'Smash'], ['Bunch Left', 'Mesh'],
  ],
  nine: [
    ['Spread', 'Slants'], ['Trips', 'Four Verts'], ['Trips Left', 'Sweep'], ['I-Form', 'Dive'],
    ['I-Form', 'Flood'], ['Empty', 'Curl-Flat'], ['Bunch', 'Smash'], ['Bunch Left', 'QB Keeper'],
  ],
  arena: [
    ['Spread', 'Jet Sweep'], ['Spread', 'Levels'], ['Trips', 'Hitches'], ['Trips Left', 'QB Keeper'],
    ['I-Form', 'Dive'], ['Empty', 'Four Verts'], ['Bunch', 'Mesh'], ['Bunch Left', 'Smash'],
  ],
  // High school, college and pro share these, on top of the plays drawn by hand.
  eleven: [
    ['Shotgun', 'Four Verts'], ['Pistol', 'Dive'], ['Singleback', 'Levels'], ['I-Form', 'Sweep'],
    ['Trips', 'Flood'], ['Trips Left', 'Sweep'], ['Empty', 'Slants'], ['Empty Left', 'Hitches'],
    ['Bunch', 'Smash'], ['Bunch Left', 'Jet Sweep'], ['Wishbone', 'Dive'], ['Wing-T', 'Jet Sweep'],
    ['Wing-T Left', 'Flood'], ['Goal Line', 'QB Keeper'], ['Pro Set', 'Curl-Flat'], ['Offset I', 'Dive'],
    ['Offset I Left', 'Mesh'], ['Twins', 'Smash'],
  ],
}
