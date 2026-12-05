import { hid, common, connection, constant, baseProfile } from '@kit.ConnectivityKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { DESCRIPTOR, KEYBOARD, MOUSE } from './Reports';

export interface Peer {
  address: string;
  name: string;
}
export function paired(): Peer[] {
  return connection.getPairedDevices().map((id: string): Peer => {
    let name = '';
    try { name = connection.getRemoteDeviceName(id); } catch (_) {}
    return { address: id, name: name || id };
  });
}
export class TabletLink {
  private profile?: hid.HidDeviceProfile;
  private connected = false;
  private timeout = -1;
  private target = '';
  private lastKey: Uint8Array = new Uint8Array(8);
  private buttons = 0;
  private display: (ready: boolean, message: string) => void;
  constructor(display: (ready: boolean, message: string) => void) { this.display = display; }

  open(peer: Peer): void {
    this.close();
    try {
      const p = hid.createHidDeviceProfile();
      this.profile = p;
      this.target = peer.address;
      this.display(false,'正在连接 ' + peer.name);
      p.on('connectionStateChange', (event: baseProfile.StateChangeParam) => {
        if (this.profile !== p || event.deviceId !== this.target) return;
        if (event.state === constant.ProfileConnectionState.STATE_CONNECTED) {
          clearTimeout(this.timeout);
          this.connected = true;
          this.display(true,peer.name);
        } else if (event.state === constant.ProfileConnectionState.STATE_DISCONNECTED) {
          this.close('连接已断开，可重新选择平板');
        }
      });
      p.onGetReport((request: hid.GetReportData) => {
        if (this.profile !== p) return;
        try {
          if (request.type !== hid.ReportType.REPORT_TYPE_INPUT) {
            p.reportError(hid.ErrorReason.RSP_UNSUPPORTED_REQ);
          } else if (request.id === KEYBOARD || request.id === MOUSE) {
            const state = request.id === KEYBOARD ? this.lastKey : new Uint8Array([this.buttons,0,0,0]);
            const length = request.bufferSize > 0 ? Math.min(state.length,request.bufferSize) : state.length;
            p.replyReport(request.type,request.id,state.slice(0,length));
          } else {
            p.reportError(hid.ErrorReason.RSP_INVALID_REPORT_ID);
          }
        } catch (err) { this.close('读取键鼠状态失败 · ' + (err as BusinessError).code); }
      });
      const sdp: hid.HidDeviceSdp = {
        name: 'WPS Pad', description: 'Keyboard and pointer', provider: 'WpsPad',
        subclass: hid.Subclass.SUBCLASS_COMBO, descriptors: DESCRIPTOR
      };
      const qos: hid.HidDeviceQos = {};
      this.timeout = setTimeout(() => {
        if (this.profile === p) this.close('连接超时，请确认平板已配对并打开蓝牙');
      },15000);
      p.registerHidDevice(sdp,qos,qos,(registered: boolean) => {
        if (this.profile !== p) return;
        if (!registered) { this.close('键鼠注册已结束，请重新连接'); return; }
        try {
          const address: common.BluetoothAddress = {
            address: peer.address, addressType: common.BluetoothAddressType.VIRTUAL
          };
          p.connect(address);
        } catch (err) { this.close('连接失败 · ' + (err as BusinessError).code); }
      });
    } catch (err) { this.close('键鼠注册失败 · ' + (err as BusinessError).code); }
  }
  send(id: number, bytes: Uint8Array): void {
    if (!this.profile || !this.connected) return;
    try {
      this.profile.sendReport(id, bytes);
      if (id === KEYBOARD) this.lastKey = bytes;
      if (id === MOUSE) this.buttons = bytes[0];
    }
    catch (err) { this.close('发送中断 · ' + (err as BusinessError).code); }
  }
  close(message: string = '未连接'): void {
    clearTimeout(this.timeout);
    const p = this.profile;
    this.profile = undefined;
    if (p) {
      if (this.connected) {
        try { p.sendReport(KEYBOARD,new Uint8Array(8)); } catch (_) {}
        try { p.sendReport(MOUSE,new Uint8Array(4)); } catch (_) {}
      }
      try { p.offGetReport(); } catch (_) {}
      try { p.off('connectionStateChange'); } catch (_) {}
      try { p.unregisterHidDevice(); } catch (_) {}
    }
    this.connected = false;
    this.buttons = 0; this.lastKey = new Uint8Array(8);
    this.display(false,message);
  }
}
