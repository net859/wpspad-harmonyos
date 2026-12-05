import { abilityAccessCtrl, common } from '@kit.AbilityKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { ROWS, face, keyPacket, mousePackets, KEYBOARD, MOUSE } from '../input/Reports';
import { Surface } from '../input/Surface';
import { paired, Peer, TabletLink } from '../input/TabletLink';

@Entry
@Component
struct Index {
  @State ready: boolean = false;
  @State status: string = '请先在系统蓝牙设置中配对手机和平板';
  @State devices: Peer[] = [];
  @State picking: boolean = false;
  @State mode: string = 'keyboard';
  @State shift: boolean = false;
  @State ctrl: boolean = false;
  @State pressed: string = '';
  private widthVp = 1;
  private heightVp = 1;
  private timer = -1;
  private listRequest = 0;
  private surface: Surface = new Surface({
    key: (key: string) => this.typeKey(key),
    mouse: (b: number,x: number,y: number,w: number) => {
      mousePackets(b,x,y,w).forEach((packet: Uint8Array) => this.link.send(MOUSE,packet));
    },
    mode: (mode: string) => { this.mode = mode; this.pressed = ''; }
  });
  private link: TabletLink = new TabletLink((ready: boolean,message: string) => {
    this.ready = ready; this.status = message;
    if (!ready) this.resetSurface();
  });

  private resetSurface(): void {
    clearTimeout(this.timer);
    this.surface.cancel();
    this.surface.change('keyboard');
    this.shift = false; this.ctrl = false; this.pressed = '';
  }
  onPageHide(): void {
    this.listRequest++;
    this.picking = false;
    this.link.close();
  }
  aboutToDisappear(): void { this.onPageHide(); }

  private async selectDevice(): Promise<void> {
    const request = ++this.listRequest;
    this.picking = true;
    this.devices = [];
    try {
      const ctx = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const result = await abilityAccessCtrl.createAtManager().requestPermissionsFromUser(ctx,
        ['ohos.permission.ACCESS_BLUETOOTH']);
      if (request !== this.listRequest) return;
      if (result.authResults[0] !== 0) { this.status = '请在系统设置中允许蓝牙权限后重试'; return; }
      this.devices = paired();
      this.status = this.devices.length ? '选择要控制的平板' : '未找到已配对设备，请先在系统设置中配对';
    } catch (err) {
      if (request === this.listRequest) this.status = '读取设备失败 · ' + (err as BusinessError).code;
    }
  }
  private typeKey(key: string): void {
    if (!this.ready) return;
    if (key === 'Shift') { this.shift = !this.shift; return; }
    if (key === 'Ctrl') { this.ctrl = !this.ctrl; return; }
    this.link.send(KEYBOARD,keyPacket(key,(this.ctrl ? 1 : 0) | (this.shift ? 2 : 0)));
    this.link.send(KEYBOARD,new Uint8Array(8));
    this.shift = false; this.ctrl = false;
  }
  private touch(event: TouchEvent): void {
    if (!this.ready) return;
    clearTimeout(this.timer);
    if (event.type === TouchType.Cancel) { this.surface.cancel(); this.pressed = ''; }
    else {
      const now = Date.now();
      event.changedTouches.forEach((t: TouchObject) => {
        const u = t.x / this.widthVp, v = t.y / this.heightVp;
        if (event.type === TouchType.Down) {
          const row = ROWS[Math.min(ROWS.length-1,Math.max(0,Math.floor(v*ROWS.length)))];
          const key = row[Math.min(row.length-1,Math.max(0,Math.floor(u*row.length)))];
          this.surface.down(t.id,t.x,t.y,u >= 0.22 && u <= 0.78 && v >= 0.17 && v <= 0.83,key,now);
          if (this.mode === 'keyboard') this.pressed = key;
        } else if (event.type === TouchType.Move) this.surface.move(t.id,t.x,t.y,now);
        else if (event.type === TouchType.Up) {
          this.surface.up(t.id,t.x,t.y,now);
          this.pressed = '';
        }
      });
    }
    if (this.surface.points.size === 0 && this.mode === 'temporary') {
      this.timer = setTimeout(() => this.surface.idle(),2000);
    }
  }

  build() {
    Column({space: 4}) {
      Row({space: 8}) {
        Text(this.status).fontSize(13).fontColor('#D8E4F1').layoutWeight(1).maxLines(2)
        if (this.ready) {
          Button(this.mode === 'keyboard' ? '触控板' : '键盘').height(32).fontSize(14)
            .onClick(() => { clearTimeout(this.timer); this.surface.toggle(); })
          Button('断开').height(32).fontSize(14).onClick(() => this.link.close())
        } else {
          Button(this.picking ? '刷新设备' : '连接平板').height(32).fontSize(14)
            .onClick(() => { this.selectDevice(); })
        }
      }.height(38).width('100%')
      if (this.picking && !this.ready) {
        List({space: 6}) {
          ForEach(this.devices,(peer: Peer) => {
            ListItem() {
              Button(peer.name).width('100%').onClick(() => {
                this.picking = false; this.link.open(peer);
              })
            }
          },(peer: Peer) => peer.address)
        }.layoutWeight(1).width('100%')
      } else {
        Stack({alignContent: Alignment.Center}) {
          Column() {
            ForEach(ROWS,(row: string[]) => {
              Row() {
                ForEach(row,(key: string) => {
                  Stack() {
                    Text(face(key,this.shift)).fontSize(key.length > 1 ? 14 : 19)
                      .fontColor('#EDF4FF').maxLines(1)
                  }.layoutWeight(1).height('100%').borderRadius(8)
                  .border({width: 2,color: '#111A26'})
                  .backgroundColor(this.pressed === key || (key === 'Shift' && this.shift) ||
                    (key === 'Ctrl' && this.ctrl) ? '#2475A9' : '#2C3C50')
                },(key: string) => key)
              }.width('100%').layoutWeight(1)
            },(row: string[]) => row[0])
          }.width('100%').height('100%')
          if (this.mode !== 'keyboard') {
            Column({space: 8}) {
              Text(this.mode === 'temporary' ? '临时触控板' : '触控板').fontSize(22).fontColor('#FFFFFF')
              Text('轻点定位 · 双指滚动 · 按住后拖选').fontSize(13).fontColor('#CCDFEE')
            }.justifyContent(FlexAlign.Center)
            .width(this.mode === 'temporary' ? '56%' : '100%')
            .height(this.mode === 'temporary' ? '66%' : '100%')
            .borderRadius(16).backgroundColor(this.mode === 'temporary' ? '#ED213C50' : '#213C50')
            .border({width: 1,color: '#6397AA'})
          }
          // Keep the touch target mounted while the temporary pad appears under a moving finger.
          Row().width('100%').height('100%').backgroundColor(Color.Transparent).hitTestBehavior(HitTestMode.Block)
            .onAreaChange((_: Area,a: Area) => {
              this.widthVp = Math.max(1,Number(a.width)); this.heightVp = Math.max(1,Number(a.height));
            })
            .onTouch((event: TouchEvent) => this.touch(event))
        }.width('100%').layoutWeight(1)
      }
    }.width('100%').height('100%').padding(6).backgroundColor('#111A26')
  }
}
