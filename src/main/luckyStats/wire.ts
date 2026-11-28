// TCP and file reads may split the payload-size table itself. Feed the SDK only
// whole events; its stream decoder assumes that initial table is already whole.
export class EventFramer {
  pending: Buffer;
  sizes: Map<number, number>;
  ended: boolean;
  onEvent: (event: Buffer, command: number) => boolean | void;
  constructor(onEvent: (event: Buffer, command: number) => boolean | void) {
    this.onEvent = onEvent;
    this.pending = Buffer.alloc(0);
    this.sizes = new Map();
    this.ended = false;
  }
  push(data: Buffer) {
    if (this.ended) return;
    this.pending = Buffer.concat([this.pending, Buffer.from(data)]);
    let offset = 0;
    while (offset < this.pending.length) {
      const command = this.pending[offset],
        remaining = this.pending.length - offset;
      if (command === 72) {
        if (remaining < 5) break;
        if (this.pending.subarray(offset, offset + 5).toString() !== 'HELO\0')
          throw new Error('invalid_network_marker');
        offset += 5;
        continue;
      }
      let size;
      if (command === 0x35) {
        if (remaining < 2) break;
        size = this.pending[offset + 1];
        if (size < 1 || (size - 1) % 3 !== 0)
          throw new Error('invalid_payload_table');
      } else {
        size = this.sizes.get(command);
        if (size === undefined) throw new Error('unknown_game_event');
      }
      if (remaining < size + 1) break;
      const event = this.pending.subarray(offset, offset + size + 1);
      offset += size + 1;
      if (command === 0x35) {
        this.sizes = new Map();
        for (let i = 2; i < event.length; i += 3)
          this.sizes.set(event[i], event.readUInt16BE(i + 1));
      }
      if (this.onEvent(event, command) === false) {
        this.ended = true;
        this.pending = Buffer.alloc(0);
        return;
      }
    }
    this.pending = Buffer.from(this.pending.subarray(offset));
    if (this.pending.length > 65536) throw new Error('event_too_large');
  }
}
