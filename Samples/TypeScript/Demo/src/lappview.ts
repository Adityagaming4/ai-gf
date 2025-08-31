/**
 * Copyright(c) Live2D Inc. All rights reserved.
 *
 * Use of this source code is governed by the Live2D Open Software license
 * that can be found at https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html.
 */

import { CubismMatrix44 } from '@framework/math/cubismmatrix44';
import { CubismViewMatrix } from '@framework/math/cubismviewmatrix';

import * as LAppDefine from './lappdefine';
import { LAppDelegate } from './lappdelegate';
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
  /**
   * コンストラクタ
   */
  public constructor() {
    this._programId = null;
    this._back = null;
    this._gear = null;

    // タッチ関係のイベント管理
    this._touchManager = new TouchManager();

    // デバイス座標からスクリーン座標に変換するための
    this._deviceToScreen = new CubismMatrix44();

    // 画面の表示の拡大縮小や移動の変換を行う行列
    this._viewMatrix = new CubismViewMatrix();
  }

  /**
   * 初期化する。
   */
  public initialize(subdelegate: LAppSubdelegate): boolean {
    this._subdelegate = subdelegate;
    const { width, height } = subdelegate.getCanvas();

    const ratio: number = width / height;
    const left: number = -ratio;
    const right: number = ratio;
    const bottom: number = LAppDefine.ViewLogicalLeft;
    const top: number = LAppDefine.ViewLogicalRight;

    this._viewMatrix.setScreenRect(left, right, bottom, top); // デバイスに対応する画面の範囲。 Xの左端、Xの右端、Yの下端、Yの上端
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

    // 表示範囲の設定
    this._viewMatrix.setMaxScale(LAppDefine.ViewMaxScale); // 限界拡張率
    this._viewMatrix.setMinScale(LAppDefine.ViewMinScale); // 限界縮小率

    // 表示できる最大範囲
    this._viewMatrix.setMaxScreenRect(
      LAppDefine.ViewLogicalMaxLeft,
      LAppDefine.ViewLogicalMaxRight,
      LAppDefine.ViewLogicalMaxBottom,
      LAppDefine.ViewLogicalMaxTop
    );

    // Initialize AI
    this._aiVTuber = new GeminiAIVTuber();

    // Initialize Voice Synthesis
    this._voiceSynth = new ElevenLabsVoiceSynthesis();

    // Setup chat interface
    this.setupChatInterface();

    // Setup global test function after initialization
    this.setupGlobalTestFunction();

    return true;
  }

  private setupGlobalTestFunction(): void {
    // Add global test function to window
    (window as any).testEmotion = () => {
      console.log('Testing emotion from LAppView...');
      const manager = this._subdelegate.getLive2DManager();
      if (manager) {
        manager.testBasicEmotion();
      } else {
        console.error('Live2D Manager not found');
      }
    };

    // Also add individual emotion tests
    (window as any).testHappy = () => {
      const manager = this._subdelegate.getLive2DManager();
      if (manager) manager.testEmotion('happy');
    };

    (window as any).testSad = () => {
      const manager = this._subdelegate.getLive2DManager();
      if (manager) manager.testEmotion('sad');
    };

    (window as any).testAngry = () => {
      const manager = this._subdelegate.getLive2DManager();
      if (manager) manager.testEmotion('angry');
    };

    console.log('✅ Global emotion test functions ready!');
    console.log('Try: testEmotion(), testHappy(), testSad(), testAngry()');
  }

  /**
   * 解放する
   */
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

  /**
   * 描画する。
   */
  public render(): void {
    this._subdelegate.getGlManager().getGl().useProgram(this._programId);

    if (this._back) {
      this._back.render(this._programId);
    }
    if (this._gear) {
      this._gear.render(this._programId);
    }

    this._subdelegate.getGlManager().getGl().flush();

    const lapplive2dmanager = this._subdelegate.getLive2DManager();
    if (lapplive2dmanager != null) {
      lapplive2dmanager.setViewMatrix(this._viewMatrix);

      lapplive2dmanager.onUpdate();
    }
  }

  /**
   * 画像の初期化を行う。
   */
  public initializeSprite(): void {
    const width: number = this._subdelegate.getCanvas().width;
    const height: number = this._subdelegate.getCanvas().height;
    const textureManager = this._subdelegate.getTextureManager();
    const resourcesPath = LAppDefine.ResourcesPath;

    let imageName = '';

    // 背景画像初期化
    imageName = LAppDefine.BackImageName;

    // 非同期なのでコールバック関数を作成
    const initBackGroundTexture = (textureInfo: TextureInfo): void => {
      const x: number = width * 0.5;
      const y: number = height * 0.5;

      const fwidth = textureInfo.width * 2.0;
      const fheight = height * 0.95;
      this._back = new LAppSprite(x, y, fwidth, fheight, textureInfo.id);
      this._back.setSubdelegate(this._subdelegate);
    };

    textureManager.createTextureFromPngFile(
      resourcesPath + imageName,
      false,
      initBackGroundTexture
    );

    // 歯車画像初期化
    imageName = LAppDefine.GearImageName;
    const initGearTexture = (textureInfo: TextureInfo): void => {
      const x = width - textureInfo.width * 0.5;
      const y = height - textureInfo.height * 0.5;
      const fwidth = textureInfo.width;
      const fheight = textureInfo.height;
      this._gear = new LAppSprite(x, y, fwidth, fheight, textureInfo.id);
      this._gear.setSubdelegate(this._subdelegate);
    };

    textureManager.createTextureFromPngFile(
      resourcesPath + imageName,
      false,
      initGearTexture
    );

    // シェーダーを作成
    if (this._programId == null) {
      this._programId = this._subdelegate.createShader();
    }
  }

  /**
   * タッチされた時に呼ばれる。
   *
   * @param pointX スクリーンX座標
   * @param pointY スクリーンY座標
   */
  public onTouchesBegan(pointX: number, pointY: number): void {
    this._touchManager.touchesBegan(
      pointX * window.devicePixelRatio,
      pointY * window.devicePixelRatio
    );
  }

  /**
   * タッチしているときにポインタが動いたら呼ばれる。
   *
   * @param pointX スクリーンX座標
   * @param pointY スクリーンY座標
   */
  public onTouchesMoved(pointX: number, pointY: number): void {
    const posX = pointX * window.devicePixelRatio;
    const posY = pointY * window.devicePixelRatio;

    const lapplive2dmanager = this._subdelegate.getLive2DManager();

    const viewX: number = this.transformViewX(this._touchManager.getX());
    const viewY: number = this.transformViewY(this._touchManager.getY());

    this._touchManager.touchesMoved(posX, posY);

    lapplive2dmanager.onDrag(viewX, viewY);
  }

  /**
   * タッチが終了したら呼ばれる。
   *
   * @param pointX スクリーンX座標
   * @param pointY スクリーンY座標
   */
  public onTouchesEnded(pointX: number, pointY: number): void {
    const posX = pointX * window.devicePixelRatio;
    const posY = pointY * window.devicePixelRatio;

    const lapplive2dmanager = this._subdelegate.getLive2DManager();

    // タッチ終了
    lapplive2dmanager.onDrag(0.0, 0.0);

    // シングルタップ
    const x: number = this.transformViewX(posX);
    const y: number = this.transformViewY(posY);

    if (LAppDefine.DebugTouchLogEnable) {
      LAppPal.printMessage(`[APP]touchesEnded x: ${x} y: ${y}`);
    }
    lapplive2dmanager.onTap(x, y);

    // 歯車にタップしたか
    if (this._gear.isHit(posX, posY)) {
      lapplive2dmanager.nextScene();
    }
  }

  /**
   * X座標をView座標に変換する。
   *
   * @param deviceX デバイスX座標
   */
  public transformViewX(deviceX: number): number {
    const screenX: number = this._deviceToScreen.transformX(deviceX); // 論理座標変換した座標を取得。
    return this._viewMatrix.invertTransformX(screenX); // 拡大、縮小、移動後の値。
  }

  /**
   * Y座標をView座標に変換する。
   *
   * @param deviceY デバイスY座標
   */
  public transformViewY(deviceY: number): number {
    const screenY: number = this._deviceToScreen.transformY(deviceY); // 論理座標変換した座標を取得。
    return this._viewMatrix.invertTransformY(screenY);
  }

  /**
   * X座標をScreen座標に変換する。
   * @param deviceX デバイスX座標
   */
  public transformScreenX(deviceX: number): number {
    return this._deviceToScreen.transformX(deviceX);
  }

  /**
   * Y座標をScreen座標に変換する。
   *
   * @param deviceY デバイスY座標
   */
  public transformScreenY(deviceY: number): number {
    return this._deviceToScreen.transformY(deviceY);
  }

  private setupChatInterface(): void {
    // Create chat UI if it doesn't exist
    if (!document.getElementById('vtuber-chat')) {
      this.createChatUI();
    }

    // Setup event listeners
    const sendButton = document.getElementById('send-button');
    const chatInput = document.getElementById('chat-input') as HTMLInputElement;

    sendButton?.addEventListener('click', () => this.handleUserInput());
    chatInput?.addEventListener('keypress', e => {
      if (e.key === 'Enter') {
        this.handleUserInput();
      }
    });

    // Add stop voice button functionality
    const stopVoiceButton = document.getElementById('stop-voice');
    stopVoiceButton?.addEventListener('click', () => {
      speechSynthesis.cancel();
      this.updateVoiceStatus('Voice Stopped');
    });

    // Test voice button (separate from AI chat)
    const testVoiceButton = document.getElementById('test-voice');
    testVoiceButton?.addEventListener('click', async () => {
      console.log('🎵 Test voice button clicked');
      try {
        await this._voiceSynth.speakText('Hello! This is a test. Can you hear me?');
        console.log('✅ Test voice completed');
      } catch (error) {
        console.error('❌ Test voice failed:', error);
      }
    });

    // Add emotion test button listeners
    const testButtons = {
      'test-debug': () => this.testDebugEmotion(),
      'test-happy': () => this.testEmotion('happy'),
      'test-sad': () => this.testEmotion('sad'),
      'test-angry': () => this.testEmotion('angry'),
      'test-surprised': () => this.testEmotion('surprised'),
      'test-dramatic': () => this.testEmotion('dramatic')
    };

    Object.entries(testButtons).forEach(([id, handler]) => {
      const button = document.getElementById(id);
      button?.addEventListener('click', handler);
    });
  }

  private testDebugEmotion(): void {
    console.log('🔍 Running emotion debug test...');
    const manager = this._subdelegate.getLive2DManager();
    if (manager) {
      manager.testBasicEmotion();
    }
  }

  private testEmotion(emotionName: string): void {
    console.log(`🎭 Testing emotion: ${emotionName}`);
    const manager = this._subdelegate.getLive2DManager();
    if (manager && typeof manager.testEmotion === 'function') {
      manager.testEmotion(emotionName as any);
    } else {
      console.error('Manager or testEmotion method not found');
    }
  }

  private createChatUI(): void {
    const chatContainer = document.createElement('div');
    chatContainer.innerHTML = `
            <div id="vtuber-chat" style="
                position: fixed; 
                bottom: 20px; 
                left: 20px; 
                background: rgba(255,255,255,0.95); 
                padding: 20px; 
                border-radius: 15px;
                box-shadow: 0 4px 20px rgba(0,0,0,0.15);
                max-width: 450px;
                font-family: 'Arial', sans-serif;
                z-index: 1000;
            ">
                <h3 style="margin-top: 0; color: #ff69b4; text-align: center;">
                    💬 Chat with Your VTuber
                </h3>
                <div id="chat-display" style="
                    height: 200px; 
                    overflow-y: auto; 
                    margin-bottom: 15px; 
                    padding: 15px;
                    background: #f8f9fa;
                    border-radius: 10px;
                    border: 1px solid #e9ecef;
                "></div>
                <div style="display: flex; gap: 10px;">
                    <input type="text" id="chat-input" placeholder="Say something cute! ✨" style="
                        flex: 1; 
                        padding: 12px; 
                        border: 2px solid #ff69b4; 
                        border-radius: 25px;
                        outline: none;
                        font-size: 14px;
                    " />
                    <button id="send-button" style="
                        padding: 12px 20px; 
                        background: linear-gradient(45deg, #ff69b4, #ff1493); 
                        color: white; 
                        border: none; 
                        border-radius: 25px; 
                        cursor: pointer;
                        font-weight: bold;
                        transition: all 0.3s ease;
                    ">💫 Send</button>
                </div>
                <div id="voice-controls" style="
                    display: flex; 
                    justify-content: center; 
                    margin-top: 10px;
                    gap: 10px;
                ">
                    <button id="test-voice" style="
                        padding: 8px 16px; 
                        background: #17a2b8; 
                        color: white; 
                        border: none; 
                        border-radius: 15px; 
                        cursor: pointer;
                        font-size: 12px;
                    ">🎵 Test Voice</button>
                    <button id="stop-voice" style="
                        padding: 8px 16px; 
                        background: #dc3545; 
                        color: white; 
                        border: none; 
                        border-radius: 15px; 
                        cursor: pointer;
                        font-size: 12px;
                    ">🔇 Stop Voice</button>
                    <span id="voice-status" style="
                        padding: 8px 16px; 
                        background: #28a745; 
                        color: white; 
                        border-radius: 15px; 
                        font-size: 12px;
                    ">🎤 Voice Ready</span>
                </div>
      <!-- Add emotion test section -->
      <div id="emotion-tests" style="
        margin-top: 15px;
        padding: 10px;
        background: #f0f8ff;
        border-radius: 10px;
        border: 1px solid #b0d4f1;
      ">
        <h4 style="margin: 0 0 10px 0; color: #4169e1; text-align: center;">
           Emotion Tests
        </h4>
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;">
          <button id="test-debug" style="padding: 6px; background: #6c757d; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 11px;">
            🔍 Debug
          </button>
          <button id="test-happy" style="padding: 6px; background: #28a745; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 11px;">
            😊 Happy
          </button>
          <button id="test-sad" style="padding: 6px; background: #007bff; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 11px;">
            😢 Sad
          </button>
          <button id="test-angry" style="padding: 6px; background: #dc3545; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 11px;">
            😠 Angry
          </button>
          <button id="test-surprised" style="padding: 6px; background: #ffc107; color: black; border: none; border-radius: 8px; cursor: pointer; font-size: 11px;">
            😲 Surprised
          </button>
          <button id="test-dramatic" style="padding: 6px; background: #6f42c1; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 11px;">
            🎭 Dramatic
          </button>
        </div>
      </div>
            </div>
        `;

    document.body.appendChild(chatContainer);
  }

  private async handleUserInput(): Promise<void> {
    const chatInput = document.getElementById('chat-input') as HTMLInputElement;
    const chatDisplay = document.getElementById('chat-display');

    if (!chatInput || !chatDisplay) return;

    const userMessage = chatInput.value.trim();
    if (!userMessage) return;

    // Display user message
    this.addMessageToChat('You', userMessage, 'user');
    chatInput.value = '';

    // Show loading indicator
    this.addMessageToChat('AI VTuber', 'Thinking... 💭', 'ai', true);

    try {
      // Get AI response
      const aiResponse = await this._aiVTuber.getAIResponse(userMessage);

      // Remove loading message
      this.removeLoadingMessage();

      // Display AI response
      this.addMessageToChat('AI VTuber', aiResponse, 'ai');

      // 🎤 NEW: Speak the AI response with anime voice
      this.updateVoiceStatus('Speaking...');
      await this._voiceSynth.speakText(aiResponse);
      this.updateVoiceStatus('Voice Ready');

      // Process emotions from AI response
      this._subdelegate.getLive2DManager().processTextEmotion(aiResponse);

    } catch (error) {
      this.removeLoadingMessage();
      this.addMessageToChat(
        'AI VTuber',
        'Sorry~ Something went wrong! (>_<)',
        'ai'
      );
      this.updateVoiceStatus('Voice Error');
    }
  }

  private updateVoiceStatus(status: string): void {
    const voiceStatus = document.getElementById('voice-status');
    if (voiceStatus) {
      voiceStatus.textContent = `🎤 ${status}`;
      
      // Change color based on status
      if (status.includes('Speaking')) {
        voiceStatus.style.background = '#ffc107'; // Yellow for speaking
      } else if (status.includes('Error') || status.includes('Stopped')) {
        voiceStatus.style.background = '#dc3545'; // Red for error/stopped
      } else {
        voiceStatus.style.background = '#28a745'; // Green for ready
      }
    }
  }

  private addMessageToChat(
    sender: string,
    message: string,
    type: 'user' | 'ai',
    isLoading = false
  ): void {
    const chatDisplay = document.getElementById('chat-display');
    if (!chatDisplay) return;

    const messageElement = document.createElement('div');
    messageElement.className = `message ${type} ${isLoading ? 'loading' : ''}`;

    const isUser = type === 'user';
    messageElement.style.cssText = `
            margin-bottom: 12px; 
            padding: 12px 16px; 
            border-radius: 18px;
            max-width: 80%;
            ${
              isUser
                ? 'background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; margin-left: auto; text-align: right;'
                : 'background: linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%); color: #333; margin-right: auto;'
            }
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            animation: fadeIn 0.3s ease-in;
        `;

    messageElement.innerHTML = `
            <div style="font-weight: bold; font-size: 12px; margin-bottom: 4px; opacity: 0.8;">
                ${isUser ? '👤 ' + sender : '🎭 ' + sender}
            </div>
            <div>${message}</div>
        `;

    chatDisplay.appendChild(messageElement);
    chatDisplay.scrollTop = chatDisplay.scrollHeight;
  }

  private removeLoadingMessage(): void {
    const loadingMessage = document.querySelector('.message.loading');
    if (loadingMessage) {
      loadingMessage.remove();
    }
  }

  _touchManager: TouchManager; // タッチマネージャー
  _deviceToScreen: CubismMatrix44; // デバイスからスクリーンへの行列
  _viewMatrix: CubismViewMatrix; // viewMatrix
  _programId: WebGLProgram; // シェーダID
  _back: LAppSprite; // 背景画像
  _gear: LAppSprite; // ギア画像
  _changeModel: boolean; // モデル切り替えフラグ
  _isClick: boolean; // クリック中
  private _subdelegate: LAppSubdelegate;
  private _aiVTuber: GeminiAIVTuber;
  private _voiceSynth: ElevenLabsVoiceSynthesis; // 🎤 NEW: Voice synthesis
}
