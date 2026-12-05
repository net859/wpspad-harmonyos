// Separate report IDs allow the tablet to route typing and pointer motion independently.
export const KEYBOARD = 1;
export const MOUSE = 2;
export const DESCRIPTOR = new Uint8Array([
  0x05,0x01, 0x09,0x06, 0xa1,0x01, 0x85,KEYBOARD,
  0x05,0x07, 0x19,0xe0, 0x29,0xe7, 0x15,0, 0x25,1, 0x75,1, 0x95,8, 0x81,2,
  0x75,8, 0x95,1, 0x81,1,
  0x19,0, 0x29,0x65, 0x15,0, 0x25,0x65, 0x75,8, 0x95,6, 0x81,0, 0xc0,
  0x05,1, 0x09,2, 0xa1,1, 0x85,MOUSE, 0x09,1, 0xa1,0,
  0x05,9, 0x19,1, 0x29,3, 0x15,0, 0x25,1, 0x95,3, 0x75,1, 0x81,2,
  0x95,1, 0x75,5, 0x81,1, 0x05,1, 0x09,0x30, 0x09,0x31, 0x09,0x38,
  0x15,0x81, 0x25,0x7f, 0x75,8, 0x95,3, 0x81,6, 0xc0,0xc0
]);

export const ROWS: string[][] = [
  ['1','2','3','4','5','6','7','8','9','0','-','=','退格'],
  ['Tab','q','w','e','r','t','y','u','i','o','p','[',']'],
  ['Shift','a','s','d','f','g','h','j','k','l',';',"'","回车"],
  ['Ctrl','z','x','c','v','b','n','m',',','.','/','\\','↑'],
  ['Esc','`','全选','撤销','复制','粘贴','空格','←','↓','→']
];
export const SHIFT_BASE = "1234567890-=[];',./\\";
export const SHIFT_FACE = '!@#$%^&*()_+{}:"<>?|';
export function face(key: string, shifted: boolean): string {
  if (!shifted) return key;
  if (key === '`') return '~';
  const i = SHIFT_BASE.indexOf(key);
  return i >= 0 ? SHIFT_FACE.charAt(i) : (key.length === 1 ? key.toUpperCase() : key);
}
const special = new Map<string,number>([
  ['`',53],['回车',40],['Esc',41],['退格',42],['Tab',43],['空格',44],['-',45],['=',46],
  ['[',47],[']',48],['\\',49],[';',51],["'",52],[',',54],['.',55],['/',56],
  ['→',79],['←',80],['↓',81],['↑',82]
]);
export function keyPacket(key: string, mods: number): Uint8Array {
  const shortcuts = ['全选','撤销','复制','粘贴'];
  const shortcut = shortcuts.indexOf(key);
  let symbol = key;
  if (shortcut >= 0) {
    symbol = 'azcv'.charAt(shortcut);
    mods = 1;
  }
  let usage = special.get(symbol) ?? 0;
  if (symbol.length === 1 && symbol >= 'a' && symbol <= 'z') usage = symbol.charCodeAt(0) - 93;
  if (symbol >= '1' && symbol <= '9' && symbol.length === 1) usage = symbol.charCodeAt(0) - 19;
  if (symbol === '0') usage = 39;
  return new Uint8Array([mods,0,usage,0,0,0,0,0]);
}

export function mousePackets(buttons: number, dx: number, dy: number, wheel: number): Uint8Array[] {
  const parts = Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(wheel))/127));
  const packets: Uint8Array[] = [];
  let x = 0, y = 0, w = 0;
  for (let n = 1; n <= parts; n++) {
    const nx = Math.round(dx*n/parts), ny = Math.round(dy*n/parts), nw = Math.round(wheel*n/parts);
    packets.push(new Uint8Array([buttons,nx-x,ny-y,nw-w]));
    x = nx; y = ny; w = nw;
  }
  return packets;
}
