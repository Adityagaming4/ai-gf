/**
 * Copyright(c) Live2D Inc. All rights reserved.
 *
 * Use of this source code is governed by the Live2D Open Software license
 * that can be found at https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html.
 */

import { CubismMatrix44 } from '@framework/math/cubismmatrix44';
import { CubismViewMatrix } from '@framework/math/cubismviewmatrix';

import * as LAppDefine from './lappdefine';
import { LAppPal } from './lapppal';
import { LAppSprite } from './lappsprite';
import { TextureInfo } from './lapptexturemanager';
import { TouchManager } from './touchmanager';
import { LAppSubdelegate } from './lappsubdelegate';
import { GeminiAIVTuber } from './ai-processor';
import { ElevenLabsVoiceSynthesis } from './voice-synthesis';

/**
 * 描画クラス。
 */
export class LAppView {
  public constructor() {
    this._programId = null;
    this._back = null;
    this._gear = null;

    this._touchManager = new TouchManager();
    this._deviceToScreen = new CubismMatrix44();
    this._viewMatrix = new CubismViewMatrix();
  }

  public initialize(subdelegate: LAppSubdelegate): boolean {
    this._subdelegate = subdelegate;
    const { width, height } = subdelegate.getCanvas();

    const ratio: number = width / height;
    const left: number = -ratio;
    const right: number = ratio;
    const bottom: number = LAppDefine.ViewLogicalLeft;
    const top: number = LAppDefine.ViewLogicalRight;

    this._viewMatrix.setScreenRect(left, right, bottom, top);
    this._viewMatrix.scale(LAppDefine.ViewScale, LAppDefine.ViewScale);

    this._deviceToScreen.loadIdentity();
    if (width > height) {
      const screenW: number = Math.abs(right - left);
      this._deviceToScreen.scaleRelative(screenW / width, -screenW / width);
    } else {
      const screenH: number = Math.abs(top - bottom);
      this._deviceToScreen.scaleRelative(screenH / height, -screenH / height);
    }
    this._deviceToScreen.translateRelative(-width * 0.5, -height * 0.5);

    this._viewMatrix.setMaxScale(LAppDefine.ViewMaxScale);
    this._viewMatrix.setMinScale(LAppDefine.ViewMinScale);

    this._viewMatrix.setMaxScreenRect(
      LAppDefine.ViewLogicalMaxLeft,
      LAppDefine.ViewLogicalMaxRight,
      LAppDefine.ViewLogicalMaxBottom,
      LAppDefine.ViewLogicalMaxTop
    );

    // Initialize AI + voice
    this._aiVTuber = new GeminiAIVTuber();
    this._voiceSynth = new ElevenLabsVoiceSynthesis();

    // Setup chat interface (glass input bar)
    this.setupChatInterface();

    return true;
  }

  public release(): void {
    this._viewMatrix = null;
    this._touchManager = null;
    this._deviceToScreen = null;

    this._gear.release();
    this._gear = null;

    this._back.release();
    this._back = null;

    this._subdelegate.getGlManager().getGl().deleteProgram(this._programId);
    this._programId = null;
  }

  public render(): void {
    this._subdelegate.getGlManager().getGl().useProgram(this._programId);

    if (this._back) this._back.render(this._programId);
    if (this._gear) this._gear.render(this._programId);

    this._subdelegate.getGlManager().getGl().flush();

    const lapplive2dmanager = this._subdelegate.getLive2DManager();
    if (lapplive2dmanager) {
      lapplive2dmanager.setViewMatrix(this._viewMatrix);
      lapplive2dmanager.onUpdate();
    }
  }

  public initializeSprite(): void {
    const width: number = this._subdelegate.getCanvas().width;
    const height: number = this._subdelegate.getCanvas().height;
    const textureManager = this._subdelegate.getTextureManager();
    const resourcesPath = LAppDefine.ResourcesPath;

    // 背景
    textureManager.createTextureFromPngFile(
      resourcesPath + LAppDefine.BackImageName,
      false,
      (textureInfo: TextureInfo): void => {
        this._back = new LAppSprite(width * 0.5, height * 0.5, width, height, textureInfo.id);
        this._back.setSubdelegate(this._subdelegate);
      }
    );

    // 歯車
    textureManager.createTextureFromPngFile(
      resourcesPath + LAppDefine.GearImageName,
      false,
      (textureInfo: TextureInfo): void => {
        this._gear = new LAppSprite(
          width - textureInfo.width * 0.5,
          height - textureInfo.height * 0.5,
          textureInfo.width,
          textureInfo.height,
          textureInfo.id
        );
        this._gear.setSubdelegate(this._subdelegate);
      }
    );

    if (this._programId == null) {
      this._programId = this._subdelegate.createShader();
    }
  }

  // ====== Touch Events ======
  public onTouchesBegan(pointX: number, pointY: number): void {
    this._touchManager.touchesBegan(
      pointX * window.devicePixelRatio,
      pointY * window.devicePixelRatio
    );
  }

  public onTouchesMoved(pointX: number, pointY: number): void {
    const posX = pointX * window.devicePixelRatio;
    const posY = pointY * window.devicePixelRatio;

    const lapplive2dmanager = this._subdelegate.getLive2DManager();
    const viewX: number = this.transformViewX(this._touchManager.getX());
    const viewY: number = this.transformViewY(this._touchManager.getY());

    this._touchManager.touchesMoved(posX, posY);
    lapplive2dmanager.onDrag(viewX, viewY);
  }

  public onTouchesEnded(pointX: number, pointY: number): void {
    const posX = pointX * window.devicePixelRatio;
    const posY = pointY * window.devicePixelRatio;

    const lapplive2dmanager = this._subdelegate.getLive2DManager();
    lapplive2dmanager.onDrag(0.0, 0.0);

    const x: number = this.transformViewX(posX);
    const y: number = this.transformViewY(posY);

    if (LAppDefine.DebugTouchLogEnable) {
      LAppPal.printMessage(`[APP]touchesEnded x: ${x} y: ${y}`);
    }
    lapplive2dmanager.onTap(x, y);

    if (this._gear.isHit(posX, posY)) {
      lapplive2dmanager.nextScene();
    }
  }

  public transformViewX(deviceX: number): number {
    const screenX: number = this._deviceToScreen.transformX(deviceX);
    return this._viewMatrix.invertTransformX(screenX);
  }

  public transformViewY(deviceY: number): number {
    const screenY: number = this._deviceToScreen.transformY(deviceY);
    return this._viewMatrix.invertTransformY(screenY);
  }

  public transformScreenX(deviceX: number): number {
    return this._deviceToScreen.transformX(deviceX);
  }

  public transformScreenY(deviceY: number): number {
    return this._deviceToScreen.transformY(deviceY);
  }

  // ====== Chat Bar ======
  private setupChatInterface(): void {
    if (!document.getElementById('vtuber-chat')) {
      this.createChatUI();
    }

    const sendButton = document.getElementById('send-button');
    const chatInput = document.getElementById('chat-input') as HTMLInputElement;

    sendButton?.addEventListener('click', () => this.handleUserInput());
    chatInput?.addEventListener('keypress', e => {
      if (e.key === 'Enter') this.handleUserInput();
    });
  }

  private createChatUI(): void {
    const chatContainer = document.createElement('div');
    chatContainer.innerHTML = `
      <div id="vtuber-chat" style="
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        backdrop-filter: blur(12px) saturate(180%);
        -webkit-backdrop-filter: blur(12px) saturate(180%);
        background: rgba(255, 255, 255, 0.15);
        border-radius: 25px;
        border: 1px solid rgba(255, 255, 255, 0.3);
        display: flex;
        align-items: center;
        padding: 10px 15px;
        gap: 10px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.25);
        z-index: 1000;
        width: 350px;
      ">
        <input type="text" id="chat-input" placeholder="Hii (〃＾▽＾〃)" style="
          flex: 1;
          border: none;
          outline: none;
          background: transparent;
          color: black;
          font-size: 14px;
          padding: 8px;
        " />
        <button id="send-button" style="
          background: linear-gradient(45deg, #ff69b4, #ff1493);
          border: none;
          border-radius: 20px;
          color: white;
          padding: 8px 16px;
          cursor: pointer;
          font-weight: bold;
        ">Send</button>
        <span id="status" style="
          font-size: 12px;
          color: #fff;
          margin-left: 10px;
          opacity: 0.8;
        ">Idle</span>
      </div>
    `;
    document.body.appendChild(chatContainer);
  }

  private async handleUserInput(): Promise<void> {
    const chatInput = document.getElementById('chat-input') as HTMLInputElement;
    const statusEl = document.getElementById('status') as HTMLSpanElement;

    if (!chatInput) return;

    const userMessage = chatInput.value.trim();
    if (!userMessage) return;

    chatInput.value = '';
    statusEl.textContent = 'Thinking... ';
    statusEl.style.color = 'black';

    try {
      const aiResponse = await this._aiVTuber.getAIResponse(userMessage);

      // Set model emotion before speaking
      this._subdelegate.getLive2DManager().processTextEmotion(aiResponse);

      // Speak and wait for it to finish
      this.updateVoiceStatus('Speaking...');
      await this._voiceSynth.speakText(aiResponse);
      this.updateVoiceStatus('Voice Ready');

      // Reset emotion back to neutral
      this._subdelegate.getLive2DManager().setNeutralExpression();

      statusEl.textContent = 'Here you go';
    } catch (error) {
      console.error(error);
      statusEl.textContent = 'Error ❌';
    }

    setTimeout(() => {
      statusEl.textContent = 'Idle';
    }, 2000);
  }

  private updateVoiceStatus(status: string): void {
    console.log(` Voice Status: ${status}`);
  }

  // ====== Private fields ======
  _touchManager: TouchManager;
  _deviceToScreen: CubismMatrix44;
  _viewMatrix: CubismViewMatrix;
  _programId: WebGLProgram;
  _back: LAppSprite;
  _gear: LAppSprite;
  _changeModel: boolean;
  _isClick: boolean;
  private _subdelegate: LAppSubdelegate;
  private _aiVTuber: GeminiAIVTuber;
  private _voiceSynth: ElevenLabsVoiceSynthesis;
}
