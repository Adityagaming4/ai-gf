/**
 * Copyright(c) Live2D Inc. All rights reserved.
 *
 * Use of this source code is governed by the Live2D Open Software license
 * that can be found at [https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html](https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html).
 */

import { CubismMatrix44 } from '@framework/math/cubismmatrix44';
import { ACubismMotion } from '@framework/motion/acubismmotion';
import { csmVector } from '@framework/type/csmvector';

import * as LAppDefine from './lappdefine';
import { LAppModel } from './lappmodel';
import { LAppPal } from './lapppal';
import { LAppSubdelegate } from './lappsubdelegate';
import { currentLipSyncAnalyzer } from './voice-synthesis';

import { EmotionAnalyzer, EmotionResult } from './emotionAnalyzer';
import { EmotionSync, EmotionBlend } from './emotionSync';

/**
 * サンプルアプリケーションにおいてCubismModelを管理するクラス
 * モデル生成と破棄、タップイベントの処理、モデル切り替えを行う。
 */
export class LAppLive2DManager {
  private emotionAnalyzer: EmotionAnalyzer;
  private emotionSync: EmotionSync;

  /**
   * 現在のシーンで保持しているすべてのモデルを解放する
   */
  private releaseAllModel(): void {
    this._models.clear();
  }

  /**
   * 画面をドラッグした時の処理
   *
   * @param x 画面のX座標
   * @param y 画面のY座標
   */
  public onDrag(x: number, y: number): void {
    const model: LAppModel = this._models.at(0);
    if (model) {
      model.setDragging(x, y);
    }
  }

  /**
   * 画面をタップした時の処理
   *
   * @param x 画面のX座標
   * @param y 画面のY座標
   */
  public onTap(x: number, y: number): void {
    if (LAppDefine.DebugLogEnable) {
      LAppPal.printMessage(
        `[APP]tap point: {x: ${x.toFixed(2)} y: ${y.toFixed(2)}}`
      );
    }

    const model: LAppModel = this._models.at(0);

    if (model.hitTest(LAppDefine.HitAreaNameHead, x, y)) {
      if (LAppDefine.DebugLogEnable) {
        LAppPal.printMessage(`[APP]hit area: [${LAppDefine.HitAreaNameHead}]`);
      }
      model.setRandomExpression();
    } else if (model.hitTest(LAppDefine.HitAreaNameBody, x, y)) {
      if (LAppDefine.DebugLogEnable) {
        LAppPal.printMessage(`[APP]hit area: [${LAppDefine.HitAreaNameBody}]`);
      }
      model.startRandomMotion(
        LAppDefine.MotionGroupTapBody,
        LAppDefine.PriorityNormal,
        this.finishedMotion,
        this.beganMotion
      );
    }
  }

  /**
   * 画面を更新するときの処理
   * モデルの更新処理及び描画処理を行う
   */
  public onUpdate(): void {
    const deltaTimeSeconds: number = LAppPal.getDeltaTime();
    const { width, height } = this._subdelegate.getCanvas();
    const projection = new CubismMatrix44();
    const model = this._models.at(0);

    if (!model) return;

    if (model.getModel()) {
      if (model.getModel().getCanvasWidth() > 1.0 && width < height) {
        model.getModelMatrix().setWidth(2.0);
        projection.scale(1.0, width / height);
      } else {
        projection.scale(height / width, 1.0);
      }

      if (this._viewMatrix != null) {
        projection.multiplyByMatrix(this._viewMatrix);
      }
    }

    // Enhanced lip sync with WIDE mouth support
    if (currentLipSyncAnalyzer) {
      const volume = currentLipSyncAnalyzer.getVolume();
      const width = currentLipSyncAnalyzer.getMouthWidth(); // Use the new method
      
      // Use the higher of volume or width for maximum mouth opening
      const maxValue = Math.max(volume, width);
      model.setExternalLipSyncValue(maxValue);
    } else {
      model.setExternalLipSyncValue(0);
    }

    // Update emotions each frame
    this.updateEmotions(deltaTimeSeconds);

    model.update();
    model.draw(projection);
  }

  // Add a simple test method
  public testBasicEmotion(): void {
    console.log("Testing basic emotion...");
    
    if (this._models.getSize() > 0) {
      const model = this._models.at(0);
      if (model) {
        // First, debug what parameters exist
        model.debugParameters();
        
        // Try setting a simple parameter directly
        console.log("Setting ParamMouthForm to 1.0");
        model.setEmotion("ParamMouthForm", 1.0);
        
        // Try a few other common parameters
        setTimeout(() => {
          console.log("Setting ParamCheek to 0.5");
          model.setEmotion("ParamCheek", 0.5);
        }, 1000);
        
        setTimeout(() => {
          console.log("Setting ParamEyeLSmile to 0.8");
          model.setEmotion("ParamEyeLSmile", 0.8);
        }, 2000);
      }
    }
  }

  public setModelEmotion(text: string): void {
    const emotionResult = this.emotionAnalyzer.analyzeText(text);
    const emotionBlends = this.emotionSync.setEmotion(emotionResult);
    
    if (emotionBlends && this._models.getSize() > 0) {
      const model = this._models.at(0);
      
      if (model) {
        emotionBlends.forEach(blend => {
          this.applyEmotionBlend(model, blend);
        });
      }
    }
  }

  private applyEmotionBlend(model: LAppModel, blend: EmotionBlend): void {
    console.log(`Applying emotion blend: ${blend.param} = ${blend.value} (${blend.blendMode})`);
    
    switch (blend.blendMode) {
      case 'replace':
        model.setParameterValueByName(blend.param, blend.value);
        break;
        
      case 'additive':
        const currentValue = model.getParameterValueByName(blend.param);
        model.setParameterValueByName(blend.param, currentValue + blend.value);
        break;
        
      case 'multiply':
        const currentValue2 = model.getParameterValueByName(blend.param);
        model.setParameterValueByName(blend.param, currentValue2 * blend.value);
        break;
    }
  }

  // Method to get current active emotions (returns Map<string, EmotionBlend>)
  public getActiveEmotions(): Map<string, EmotionBlend> {
    return this.emotionSync.getActiveEmotions();
  }

  // Method to get simple emotion values for UI display
  public getActiveEmotionValues(): Map<string, number> {
    const activeEmotions = this.emotionSync.getActiveEmotions();
    const emotionValues = new Map<string, number>();
    
    for (const [param, blend] of activeEmotions) {
      emotionValues.set(param, blend.value);
    }
    
    return emotionValues;
  }

  // Updated test emotions with proper typing
  private readonly testEmotions: Record<string, EmotionResult> = {
    happy: { emotion: 'happy', confidence: 0.9, intensity: 0.8 },
    sad: { emotion: 'sad', confidence: 0.9, intensity: 0.7 },
    angry: { emotion: 'angry', confidence: 0.9, intensity: 0.9 },
    surprised: { emotion: 'surprised', confidence: 0.8, intensity: 0.6 },
    darkAngry: { emotion: 'darkAngry', confidence: 0.9, intensity: 1.0 },
    crying: { emotion: 'crying', confidence: 0.8, intensity: 0.9 },
    dramatic: { emotion: 'dramatic', confidence: 0.7, intensity: 0.8 }
  };

  public testEmotion(emotionName: keyof typeof this.testEmotions): void {
    const emotionResult = this.testEmotions[emotionName];
    if (emotionResult) {
      const emotionBlends = this.emotionSync.setEmotion(emotionResult);
      
      if (emotionBlends && this._models.getSize() > 0) {
        const model = this._models.at(0);
        
        if (model) {
          emotionBlends.forEach(blend => {
            this.applyEmotionBlend(model, blend);
          });
        }
      }
    }
  }

  // Method to update emotions each frame
  public updateEmotions(deltaTime: number): void {
    // Fade emotions over time
    this.emotionSync.fadeEmotions(deltaTime);
    
    // Process animation queue
    const nextAnimation = this.emotionSync.dequeueAnimation();
    if (nextAnimation && this._models.getSize() > 0) {
      const model = this._models.at(0);
      
      if (model) {
        const paramIndex = model.getParameterIndex(nextAnimation.param);
        model.setParameterValueByIndex(paramIndex, nextAnimation.value);
      }
    }
  }

  // Method to clear all emotions
  public clearEmotions(): void {
    this.emotionSync.clearAllEmotions();
  }

  /**
   * 次のシーンに切りかえる
   * サンプルアプリケーションではモデルセットの切り替えを行う。
   */
  public nextScene(): void {
    const no: number = (this._sceneIndex + 1) % LAppDefine.ModelDirSize;
    this.changeScene(no);
  }

  /**
   * シーンを切り替える
   * サンプルアプリケーションではモデルセットの切り替えを行う。
   * @param index
   */
  private changeScene(index: number): void {
    this._sceneIndex = index;

    if (LAppDefine.DebugLogEnable) {
      LAppPal.printMessage(`[APP]model index: ${this._sceneIndex}`);
    }

    // ModelDir[]に保持したディレクトリ名から
    // model3.jsonのパスを決定する。
    // ディレクトリ名とmodel3.jsonの名前を一致させておくこと。
    const model: string = LAppDefine.ModelDir[index];
    const modelPath: string = LAppDefine.ResourcesPath + model + '/';
    let modelJsonName: string = LAppDefine.ModelDir[index];
    modelJsonName += '.model3.json';

    this.releaseAllModel();
    const instance = new LAppModel();
    instance.setSubdelegate(this._subdelegate);
    instance.loadAssets(modelPath, modelJsonName);
    this._models.pushBack(instance);
  }

  public setViewMatrix(m: CubismMatrix44) {
    for (let i = 0; i < 16; i++) {
      this._viewMatrix.getArray()[i] = m.getArray()[i];
    }
  }

  /**
   * モデルの追加
   */
  public addModel(sceneIndex: number = 0): void {
    this._sceneIndex = sceneIndex;
    this.changeScene(this._sceneIndex);
  }

  /**
   * コンストラクタ
   */
  public constructor() {
    this._subdelegate = null;
    this._viewMatrix = new CubismMatrix44();
    this._models = new csmVector<LAppModel>();
    this._sceneIndex = 0;

    this.emotionAnalyzer = new EmotionAnalyzer();
    this.emotionSync = new EmotionSync();
  }

  /**
   * 解放する。
   */
  public release(): void {}

  /**
   * 初期化する。
   * @param subdelegate
   */
  public initialize(subdelegate: LAppSubdelegate): void {
    this._subdelegate = subdelegate;
    this.changeScene(this._sceneIndex);
  }

  /**
   * 自身が所属するSubdelegate
   */
  private _subdelegate: LAppSubdelegate;

  _viewMatrix: CubismMatrix44; // モデル描画に用いるview行列
  _models: csmVector<LAppModel>; // モデルインスタンスのコンテナ
  private _sceneIndex: number; // 表示するシーンのインデックス値

  // モーション再生開始のコールバック関数
  beganMotion = (self: ACubismMotion): void => {
    LAppPal.printMessage('Motion Began:');
    console.log(self);
  };
  // モーション再生終了のコールバック関数
  finishedMotion = (self: ACubismMotion): void => {
    LAppPal.printMessage('Motion Finished:');
    console.log(self);
  };
}
